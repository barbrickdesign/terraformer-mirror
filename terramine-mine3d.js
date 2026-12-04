/*
 * terramine-mine3d.js — TerraMine 3D Mining Environment (Phase 3 + 4)
 * ─────────────────────────────────────────────────────────────────────────────
 * Each owned plot is a UNIQUE 3D dig site (minerals + rarity-by-depth seeded from
 * the plot's real-world Mindat geology). Tap an owned plot on the 2D map → the
 * game calls window.CFGMine3D.enter(plot).
 *
 * Phase 3 loop: walk (joystick) → dig sand pit (shovel) → collect ore → sell to
 *   the MERCHANT for in-game Energy (ARAYA Energy (⚡) placeholder).
 * Phase 4 adds: chop TREES → wood; mine CLAY; build/light a FURNACE to smelt ore
 *   into BARS; sell bars at the BANK (2×); a GENERAL STORE for upgrades (shovel,
 *   rope, stamina, backpack); the TRAIN conductor to hire idle workers; and an
 *   OIL RIG for passive idle Energy. Idle income accrues while you're away.
 *
 * Deps auto-loaded from CDN: three.js r128, nipplejs.
 * Server: mine-profile (per-plot env) + mine-settle (server-priced sales).
 * Progress persists to localStorage now; wire to cfg_player_state (Supabase) next.
 */
(function (global) {
  'use strict';

  var THREE_URL  = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js';
  var NIPPLE_URL = 'https://cdnjs.cloudflare.com/ajax/libs/nipplejs/0.10.1/nipplejs.min.js';

  /* ── Canonical mineral catalog (mirror of supabase _shared/minerals.ts). value = real-world anchored price (_shared/values.js),
     tier = fixed rarity tier for plot geology + drop odds (Ryan 2026-10-21) ── */
  var CATALOG = {
    gravel:   { id:'gravel',   name:'Gravel',      emoji:'🪨', color:0x9c9488, value:1, tier:1,   rarity:100, depthMin:0, depthMax:4  },
    quartz:   { id:'quartz',   name:'Quartz',      emoji:'⚪', color:0xe8e8ee, value:2, tier:3,   rarity:70,  depthMin:0, depthMax:8  },
    pyrite:   { id:'pyrite',   name:'Pyrite',      emoji:'🟡', color:0xc9a227, value:4, tier:5,   rarity:55,  depthMin:0, depthMax:6  },
    clay:     { id:'clay',     name:'Clay',        emoji:'🟤', color:0x8a5a3b, value:1, tier:2,   rarity:60,  depthMin:0, depthMax:5  },
    goldflk:  { id:'goldflk',  name:'Gold Flakes', emoji:'✨', color:0xffd24a, value:50, tier:12,  rarity:40,  depthMin:1, depthMax:7  },
    silver:   { id:'silver',   name:'Silver',      emoji:'⚙️', color:0xcfd6dc, value:12, tier:18,  rarity:32,  depthMin:2, depthMax:9  },
    copper:   { id:'copper',   name:'Copper',      emoji:'🟠', color:0xb87333, value:7, tier:15,  rarity:34,  depthMin:2, depthMax:9  },
    iron:     { id:'iron',     name:'Iron Ore',    emoji:'⚒️', color:0x747b84, value:4, tier:14,  rarity:30,  depthMin:3, depthMax:11 },
    coal:     { id:'coal',     name:'Coal',        emoji:'⚫', color:0x2f2f35, value:4, tier:7,   rarity:46,  depthMin:2, depthMax:10 },
    garnet:   { id:'garnet',   name:'Garnet',      emoji:'🔴', color:0x9b1c31, value:4, tier:28,  rarity:22,  depthMin:3, depthMax:10 },
    goldnug:  { id:'goldnug',  name:'Gold Nugget', emoji:'🥇', color:0xffbf00, value:199, tier:60,  rarity:14,  depthMin:4, depthMax:12 },
    sapphire: { id:'sapphire', name:'Sapphire',    emoji:'🔷', color:0x2a6cf0, value:67, tier:130, rarity:8,   depthMin:5, depthMax:13 },
    goldvein: { id:'goldvein', name:'Gold Vein',   emoji:'🟨', color:0xf5c400, value:229, tier:180, rarity:5,   depthMin:6, depthMax:14 },
    platinum: { id:'platinum', name:'Platinum',    emoji:'⬜', color:0xdfe4ea, value:122, tier:260, rarity:3,   depthMin:7, depthMax:15 },
    ree:      { id:'ree',      name:'Rare Earths', emoji:'💠', color:0x5ce1b6, value:37, tier:90, rarity:2,   depthMin:8, depthMax:16 },
    tourmaline: { id:'tourmaline', name:'Tourmaline', emoji:'🩷', color:0xe0457b, value:44, tier:110, rarity:12, depthMin:0, depthMax:8 }
  };
  var REGION_MINERALS = {
    lightning_creek:['gravel','quartz','silver','copper','iron','coal','garnet','goldnug'],
    clark_fork_main:['gravel','quartz','copper','iron','coal','pyrite','garnet','goldflk','goldnug'],
    rock_creek:['gravel','quartz','silver','copper','iron','coal','garnet','sapphire'],
    gold_creek:['gravel','quartz','pyrite','coal','goldflk','goldnug','goldvein'],
    bitterroot:['gravel','quartz','copper','iron','coal','sapphire','garnet','goldnug'],
    blackfoot:['gravel','quartz','coal','garnet','sapphire','silver','goldflk'],
    salmon_river:['gravel','quartz','goldflk','goldnug','copper','iron','goldvein'],
    american_river:['gravel','quartz','goldflk','goldnug','coal','pyrite','goldvein'],
    klondike:['gravel','quartz','goldflk','goldnug','silver','coal','platinum'],
    witwatersrand:['gravel','quartz','goldnug','goldvein','iron','coal','platinum','ree']
  };
  var DEFAULT_CANDIDATES = ['gravel','quartz','pyrite','coal','goldflk','copper','iron','garnet','goldnug'];
  var ROUGH_GEM_IDS = ['garnet','sapphire','quartz','goldnug'];

  /* ── Rock mine tunnel corridor map ─────────────────────────────────────────
   * Grid is 8×8: gx 0-7 (west→east), gz 0-7 (north-deep → south-entrance).
   * gz=7 is the mine entrance (south face of mountain), gz=0 is deepest.
   * Corridors are cumulative — each tier ADDS to the passable cell set.       */
  // Branching maze of drifts on the 8×8 grid (gz=7 = south entrance, gz=0 = deepest).
  // Each tier unlocks deeper; the wall builder draws rock faces between passable and
  // solid cells, so this data alone defines the whole tunnel network. Loops, spurs
  // (dead-ends) and back chambers with rock pillars give it a real maze feel.
  var MINE_CORRIDORS = [
    // Tier 0 — entrance shaft: a 2-wide adit driven north from the mouth.
    [[3,7],[4,7],[3,6],[4,6],[3,5],[4,5]],
    // Tier 1 — first junction: an E–W crosscut with short dead-end spurs.
    [[3,4],[4,4],[2,4],[1,4],[5,4],[6,4],[1,5],[6,5]],
    // Tier 2 — parallel drift (gz=3) forms a LOOP with the crosscut above,
    //          then wing drifts push deeper on both sides.
    [[1,3],[2,3],[3,3],[4,3],[5,3],[6,3],[1,2],[6,2],[3,2],[4,2]],
    // Tier 3 — deep gallery (gz=1) opening into mother-lode chambers, with the
    //          solid cells [2,0] and [5,0] left as rock pillars between rooms.
    [[1,1],[2,1],[3,1],[4,1],[5,1],[6,1],[0,0],[1,0],[3,0],[4,0],[6,0],[7,0]]
  ];
  // ── Per-plot seeded unique maze ──────────────────────────────────────────
  // Every plot gets its own tunnel network derived from its ID string, so no
  // two claims share the same cavern layout.  Format matches MINE_CORRIDORS:
  // four tier-arrays of [gx,gz] passable cells (tier0=shallow gz6-7, tier3=deep
  // gz0-1). The entrance shaft [3,7],[4,7] is always fixed so the portal aligns.
  function _seededRng(seed){
    var s=(seed>>>0)||1;
    return function(){ s=((s*1664525)+1013904223)>>>0; return s/4294967296; };
  }
  function _makePlotMaze(plotId){
    var h=0; for(var i=0;i<(plotId||'').length;i++) h=(h*31+(plotId||'').charCodeAt(i))>>>0;
    var rng=_seededRng(h), GRID=8, inMaze={}, cells=[];
    function add(gx,gz){ if(gx<0||gz<0||gx>=GRID||gz>=GRID) return false; var k=gx+'_'+gz; if(inMaze[k]) return false; inMaze[k]=true; cells.push([gx,gz]); return true; }
    function shuf(a){ for(var i=a.length-1;i>0;i--){ var j=Math.floor(rng()*(i+1)),t=a[i];a[i]=a[j];a[j]=t; } return a; }
    // Fixed 2-wide entrance adit so the portal always lines up
    add(3,7); add(4,7);
    var stack=[[3,7],[4,7]], maxCells=34+Math.floor(rng()*6), dirs=[[0,-1],[1,0],[-1,0],[0,1]];
    while(stack.length&&cells.length<maxCells){
      var si=Math.floor(rng()*stack.length), cur=stack[si], cx=cur[0], cz=cur[1], d=shuf(dirs.slice()), grew=false;
      for(var di=0;di<d.length;di++){ if(add(cx+d[di][0],cz+d[di][1])){ stack.push([cx+d[di][0],cz+d[di][1]]); grew=true; break; } }
      if(!grew) stack.splice(si,1);
    }
    var tiers=[[],[],[],[]];
    cells.forEach(function(c){ tiers[c[1]>=6?0:c[1]>=4?1:c[1]>=2?2:3].push(c); });
    if(!tiers[0].length) tiers[0]=[[3,7],[4,7]];
    return tiers;
  }
  function _passableCells(tier){
    var corridors=(S&&S.plotMaze)||MINE_CORRIDORS;
    var set = {};
    for (var t = 0; t <= Math.min(tier, corridors.length - 1); t++){
      var c = corridors[t] || [];
      for (var i = 0; i < c.length; i++) set[c[i][0] + '_' + c[i][1]] = true;
    }
    return set;
  }
  function _activeRockPassable(){
    var base=_passableCells(0), full=_passableCells(3), extra=(S&&S.rockUnlockedCells)||{};
    Object.keys(extra).forEach(function(k){ if(full[k]) base[k]=true; });
    return base;
  }
  function _recomputeRockDepthTier(){
    if(!S) return 0;
    var passable=_activeRockPassable(), minGz=7;
    Object.keys(passable).forEach(function(k){
      var pr=k.split('_'), gz=+pr[1];
      if(gz<minGz) minGz=gz;
    });
    S.rockDepthTier=(minGz<=1)?3:(minGz<=3)?2:(minGz<=5)?1:0;
    return S.rockDepthTier;
  }
  function _tunnelCellCenter(gx,gz,CELL,half){ return {x:(gx+0.5)*CELL-half, z:(gz+0.5)*CELL-half}; }
  function _gridCellFromPoint(x,z,CELL,half,GRID){
    var gx=Math.floor((x+half)/CELL), gz=Math.floor((z+half)/CELL);
    if(gx<0||gz<0||gx>=GRID||gz>=GRID) return null;
    return {gx:gx,gz:gz};
  }
  function _rockPassableNeighbors(passable,gx,gz){
    return {
      w: !!passable[(gx-1)+'_'+gz],
      e: !!passable[(gx+1)+'_'+gz],
      n: !!passable[gx+'_'+(gz-1)],
      s: !!passable[gx+'_'+(gz+1)]
    };
  }
  function _isPointInsideUnlockedRockTunnel(x,z,pad){
    if(!S||!S.gridInfo) return true;
    var gi=S.gridInfo, CELL=gi.CELL, half=gi.half, GRID=gi.GRID;
    var passable=S.mineType==='gem'?_passableCells(3):_activeRockPassable();
    var probe=_gridCellFromPoint(x,z,CELL,half,GRID);
    var check=[], seen={}, margin=(pad==null?0.12:pad);
    if(probe){
      for(var dx=-1;dx<=1;dx++) for(var dz=-1;dz<=1;dz++){
        var gx=probe.gx+dx, gz=probe.gz+dz, key=gx+'_'+gz;
        if(gx<0||gz<0||gx>=GRID||gz>=GRID||seen[key]||!passable[key]) continue;
        seen[key]=1; check.push([gx,gz]);
      }
    } else {
      Object.keys(passable).forEach(function(key){
        var pr=key.split('_'); check.push([+pr[0],+pr[1]]);
      });
    }
    for(var i=0;i<check.length;i++){
      var cgx=check[i][0], cgz=check[i][1];
      var cc=_tunnelCellCenter(cgx,cgz,CELL,half);
      // Only apply wall margin on edges that face non-passable cells; shared edges between
      // two passable cells have no wall, so no margin there (fixes movement at cell boundaries).
      var mW=passable[(cgx-1)+'_'+cgz]?0:margin, mE=passable[(cgx+1)+'_'+cgz]?0:margin;
      var mN=passable[cgx+'_'+(cgz-1)]?0:margin, mS=passable[cgx+'_'+(cgz+1)]?0:margin;
      if(x>=cc.x-CELL*0.5+mW&&x<=cc.x+CELL*0.5-mE&&z>=cc.z-CELL*0.5+mN&&z<=cc.z+CELL*0.5-mS) return true;
    }
    return false;
  }
  var GOLD_SILVER_ORE_IDS = ['goldflk','goldnug','goldvein','silver'];
  var BUILD_METAL_ORE_IDS = ['copper','iron'];
  var WOOD_VALUE = 3; // ARAYA Energy (⚡) per wood plank sold
  ROUGH_GEM_IDS.forEach(function(id){ var b=CATALOG[id]; if(!b) return;
    CATALOG['cut_'+id]={id:'cut_'+id,name:'Cut '+b.name,emoji:'💠',color:b.color,value:Math.round(b.value*2.5),rarity:0,depthMin:0,depthMax:0};
    CATALOG['jewel_'+id]={id:'jewel_'+id,name:b.name+' Jewelry',emoji:'💍',color:b.color,value:Math.round(b.value*4.5),rarity:0,depthMin:0,depthMax:0}; });

  /* ── Upgrade tiers (General Store) ── */
  var UPGRADES = {
    shovel:    { label:'⛏️ Shovel',   desc:'More ore per dig, less stamina', max:5, cost:function(t){return 60*t;} },
    rope:      { label:'🪢 Rope',     desc:'Dig deeper for rarer minerals',  max:5, cost:function(t){return 90*t;} },
    stamina:   { label:'💪 Stamina',  desc:'Dig longer before resting',      max:5, cost:function(t){return 50*t;} },
    backpack:  { label:'🎒 Backpack', desc:'Carry more before selling',      max:5, cost:function(t){return 70*t;} },
    boots:     { label:'🥾 Boots',    desc:'Walk faster around the claim',   max:3, cost:function(t){return 80*t;} },
    wheelbarrow:{ label:'🛞 Wheelbarrow', desc:'+20 carry capacity per tier', max:3, cost:function(t){return 110*t;} }
  };
  var ROCK_UNLOCK_DEPTH = 8;

  /* ── Mine Drone constants ─────────────────────────────────────────────────── */
  // Mirror of the MINE_DRONES catalog in clark-fork-game-routes.js (client-side copy).
  var MINE_DRONE_CATALOG = {
    mine_drone_basic: {
      id: 'mine_drone_basic', name: 'Claim Crawler Mk I', icon: '🤖',
      oreCapacity: 3, cycleMs: 180*1000, remoteMineMs: 300*1000, remoteMineYield: 8,
      arayaCostPerCycle: 2,
      upgrades: { prop: { cycleMsMult: 0.75 }, body_cavity: { oreCapacityBonus: 4 }, scanner: { remoteMineYieldMult: 1.5 } },
    },
    mine_drone_advanced: {
      id: 'mine_drone_advanced', name: 'Claim Crawler Mk II', icon: '🦾',
      oreCapacity: 6, cycleMs: 120*1000, remoteMineMs: 240*1000, remoteMineYield: 18,
      arayaCostPerCycle: 3,
      upgrades: { prop: { cycleMsMult: 0.75 }, body_cavity: { oreCapacityBonus: 4 }, scanner: { remoteMineYieldMult: 1.5 } },
    },
    // 🛸 TOP SECRET — unlocked by uncovering Area 51 (server: secrets.js → unlocks.tr3b)
    tr3b_astra: {
      id: 'tr3b_astra', name: 'TR-3B Astra', icon: '🛸', secret: true,
      oreCapacity: 12, cycleMs: 75*1000, remoteMineMs: 150*1000, remoteMineYield: 40,
      arayaCostPerCycle: 4,
      upgrades: { body_cavity: { oreCapacityBonus: 4 }, scanner: { remoteMineYieldMult: 1.5 } },
    },
  };

  /* ── Gem Mine (Member-Only) constants ─────────────────────────────────────── */
  var GEM_MINE_WAREHOUSE_COST    = 2500000; // ARAYA Energy (⚡) — top-tier idle earner (Ryan 2026-10-14: priced for a multi-month payback)
  var GEM_MINE_BOT_COST          = 1200000; // ARAYA Energy (⚡) per gem bot — ~24 cut gems/day ≈ 14.8k ⚡ gross → ~3 months to pay back
  var GEM_MINE_MAX_BOTS          = 100;     // max bots per warehouse
  var GEM_MINE_BOTS_PER_WORKER   = 10;      // 1 worker can run 10 gem bots
  var GEM_MINE_WORKER_HIRE_COST  = 50000;   // ARAYA Energy (⚡) per gem worker hired
  var GEM_MINE_WORKER_WAGE_PER_MIN = 2.0;   // ARAYA Energy (⚡) wage per gem worker per minute
  var GEM_MINE_BOT_CUTS_PER_HOUR = 1;       // cut gems produced per active bot per hour
  var GEM_MINE_RESERVE_BASE      = 1200;    // starting gem reserve per plot

  // Gem Mine exclusive minerals (all count as rough gems → cut 2.5×, jewel 4.5×)
  var GEM_MINE_RAW_IDS = ['emerald','ruby','amethyst','diamond','topaz','alexandrite'];
  GEM_MINE_RAW_IDS.forEach(function(id){ if(ROUGH_GEM_IDS.indexOf(id)<0) ROUGH_GEM_IDS.push(id); });
  CATALOG.emerald     = { id:'emerald',     name:'Emerald',     emoji:'💚', color:0x00c04a, value:240, rarity:12, depthMin:0, depthMax:8 };
  CATALOG.ruby        = { id:'ruby',        name:'Ruby',        emoji:'❤️', color:0xd91040, value:260, rarity:10, depthMin:0, depthMax:8 };
  CATALOG.amethyst    = { id:'amethyst',    name:'Amethyst',    emoji:'💜', color:0x9b30d4, value:40, rarity:18, depthMin:0, depthMax:8 };
  CATALOG.diamond     = { id:'diamond',     name:'Diamond',     emoji:'💎', color:0xcceeff, value:400, rarity:5,  depthMin:2, depthMax:8 };
  CATALOG.topaz       = { id:'topaz',       name:'Topaz',       emoji:'💛', color:0xffd060, value:90,  rarity:22, depthMin:0, depthMax:8 };
  CATALOG.alexandrite = { id:'alexandrite', name:'Alexandrite', emoji:'🌟', color:0x6ab04c, value:450, rarity:6,  depthMin:3, depthMax:8 };
  GEM_MINE_RAW_IDS.forEach(function(id){ var b=CATALOG[id]; if(!b) return;
    CATALOG['cut_'+id]  = {id:'cut_'+id,  name:'Cut '+b.name,    emoji:'💎', color:b.color, value:Math.round(b.value*2.5), rarity:0, depthMin:0, depthMax:0};
    CATALOG['jewel_'+id]= {id:'jewel_'+id,name:b.name+' Jewelry',emoji:'💍', color:b.color, value:Math.round(b.value*4.5), rarity:0, depthMin:0, depthMax:0}; });

  function hashSeed(s){ var h=2166136261>>>0; for(var i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619);} return h>>>0; }
  function mulberry32(a){ return function(){ a|=0; a=(a+0x6D2B79F5)|0; var t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; }; }
  function shuffle(arr,rnd){ var a=arr.slice(); for(var i=a.length-1;i>0;i--){ var j=Math.floor(rnd()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t; } return a; }
  function buildProfileLocal(o){
    var region=(o.region||'').toLowerCase().replace(/[^a-z_]/g,'')||'clark_fork_main';
    var score=Math.max(0,Math.min(100, o.mineralScore==null?50:o.mineralScore));
    var rnd=mulberry32(hashSeed(o.plotId+'|'+region));
    var regionKey=Object.keys(REGION_MINERALS).find(function(k){return region.indexOf(k)>=0;});
    var pool=(regionKey?REGION_MINERALS[regionKey]:DEFAULT_CANDIDATES).slice();
    var commons=pool.filter(function(id){return CATALOG[id].tier<=5;});
    var rares=pool.filter(function(id){return CATALOG[id].tier>5;});
    var pick={}; commons.forEach(function(id){pick[id]=1;});
    var rareCount=2+Math.floor(rnd()*3)+(score>=80?1:0);
    shuffle(rares,rnd).slice(0,rareCount).forEach(function(id){pick[id]=1;});
    var richness=Math.min(100,Math.round(30+score*0.6+rnd()*15));
    var maxDepth=6+Math.round(score/12);
    var ids=Object.keys(pick);
    var minerals=ids.map(function(id){ var m=CATALOG[id]; var jitter=0.6+rnd()*0.8; var boost=m.tier>20?(1+score/120):1;
      return Object.assign({},m,{abundance:Math.max(1,Math.round(m.rarity*jitter/boost))}); });
    var totalAb=minerals.reduce(function(s,m){return s+m.abundance;},0)||1;
    var expPerDig=minerals.reduce(function(s,m){return s+m.value*(m.abundance/totalAb);},0);
    var plotValue=Math.round(expPerDig*(richness/100)*100)/100;
    var signature=score>=70? minerals.slice().sort(function(a,b){return b.value-a.value;})[0].id : null;
    return { plotId:o.plotId, region:region, mineralScore:score, richness:richness, plotValue:plotValue, maxDepth:maxDepth, signature:signature, minerals:minerals };
  }
  function rollDig(profile,depth,rnd){
    var elig=profile.minerals.filter(function(m){return depth>=m.depthMin&&depth<=m.depthMax;});
    var pool=elig.length?elig:profile.minerals;
    var weighted=pool.map(function(m){return {m:m,w:m.abundance*(1+(m.tier/100)*(depth/(profile.maxDepth||10)))};});
    var total=weighted.reduce(function(s,x){return s+x.w;},0), r=rnd()*total;
    for(var i=0;i<weighted.length;i++){ r-=weighted[i].w; if(r<=0) return weighted[i].m; }
    return pool[0];
  }

  /* ── Helpers ── */
  function cfg(){ return global.RUNTIME_CONFIG || {}; }
  function loadScript(url){ return new Promise(function(res,rej){ if(document.querySelector('script[src="'+url+'"]')){return res();} var s=document.createElement('script'); s.src=url; s.onload=res; s.onerror=function(){rej(new Error('load fail '+url));}; document.head.appendChild(s); }); }
  function ensureLibs(){ var p=Promise.resolve(); if(!global.THREE) p=p.then(function(){return loadScript(THREE_URL);}); if(!global.nipplejs) p=p.then(function(){return loadScript(NIPPLE_URL);}); return p; }
  function getToken(){
    // Helper: return the player token cached at login (Supabase JWT for Supabase-auth users).
    function _playerToken(){ return S&&S.plot&&S.plot.player&&S.plot.player.token||null; }
    try{
      var c=global.__cfgSupabase;
      if(c&&c.auth&&c.auth.getSession){
        return c.auth.getSession().then(function(r){
          var tok=r&&r.data&&r.data.session?r.data.session.access_token:null;
          // Fallback: if Supabase can't produce a session (tracking-prevention blocked
          // the storage refresh, or the client was never initialised), use the token
          // that was captured when the player logged in and stored on the player object.
          // For Supabase-authenticated users this IS the Supabase JWT, so mine-settle
          // will accept it. For legacy Railway-only users it is the Railway token
          // (which mine-settle won't accept either), so the behaviour is unchanged.
          return tok||_playerToken();
        });
      }
    }catch(e){}
    // No Supabase client at all — use the player's cached token.
    return Promise.resolve(_playerToken());
  }
  function post(path, body, token){
    var c=cfg(); var url=(c.SUPABASE_URL||'').replace(/\/$/,'')+'/functions/v1/'+path;
    var headers={'Content-Type':'application/json'}; if(c.SUPABASE_ANON_KEY){headers['apikey']=c.SUPABASE_ANON_KEY; headers['Authorization']='Bearer '+(token||c.SUPABASE_ANON_KEY);}
    // Hard 10s timeout via AbortController. Without this, a slow/overloaded Supabase
    // edge function HANGS forever — and because fetchProfile only falls back on a
    // REJECTION, a hang left the 3D mine stuck on a black "Loading…" overlay
    // (buildScene never ran). On timeout we abort → the promise rejects → the caller
    // falls back (buildProfileLocal for the profile), so the mine always renders.
    var ctrl = (typeof AbortController!=='undefined') ? new AbortController() : null;
    var tId = setTimeout(function(){ try{ if(ctrl) ctrl.abort(); }catch(e){} }, 10000);
    return fetch(url,{method:'POST',headers:headers,body:JSON.stringify(body),signal:ctrl?ctrl.signal:undefined})
      .then(function(r){ clearTimeout(tId); return r.json(); })
      .catch(function(e){ clearTimeout(tId); throw e; });
  }
  function isMobile(){ return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || (('ontouchstart' in window)); }
  function requestFullscreenBestEffort(target){
    try{
      if(document.fullscreenElement) return;
      // Browsers only allow fullscreen inside a live user gesture; skip quietly
      // otherwise (the pointerup/touchend retry below picks it up on next tap).
      if(navigator.userActivation && !navigator.userActivation.isActive) return;
      var el = target || document.documentElement;
      var fn = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
      if(!fn) return;
      var p = fn.call(el);
      if (p && p.catch) p.catch(function(){});
    }catch(e){}
  }
  function lockLandscapeBestEffort(){
    try{ if(screen.orientation && screen.orientation.lock){ screen.orientation.lock('landscape').catch(function(){}); } }catch(e){}
  }
  function lsGet(k,d){ try{ var v=localStorage.getItem(k); return v==null?d:JSON.parse(v); }catch(e){ return d; } }
  function lsSet(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} }

  var S = null;
  var _localEnergy = 0, _lastEnergy = 0;

  var MINE3D_BUILD = 'v15-2026.07.07 (seeded unique maze, cave-experience walls, crystal tunnels, water features)';
  function enter(plot){
    if (S) return;
    plot = plot || {};
    // Deploy-freshness stamp: if the live console does NOT show this line (or shows
    // an older date) when you enter a mine, the site is serving a STALE bundle and
    // the rock/gem cavern geometry below won't be present regardless of source.
    try { console.info('[Mine3D] build ' + MINE3D_BUILD); } catch (e) {}
    if (isMobile()) requestFullscreenBestEffort(document.documentElement);
    ensureLibs().then(function(){ startSession(plot); }).catch(function(e){
      alert('Could not load the 3D mine engine. Check your connection and try again.');
      console.error('[Mine3D] lib load failed', e);
    });
  }

  function fetchProfile(plot){
    return post('mine-profile', { plotId:plot.plotId, region:plot.region, mineralScore:plot.mineralScore, isRiver:plot.isRiver, lat:plot.lat, lng:plot.lng, ownerId:plot.player&&plot.player.userId })
      .then(function(r){ return (r&&r.ok&&r.profile)?r.profile:buildProfileLocal(plot); })
      .catch(function(){ return buildProfileLocal(plot); });
  }

  function saveKey(plot){ return 'cfgMine_' + (plot.player&&plot.player.userId||'guest') + '_' + plot.plotId; }

  /* ── Camp settlement: local Energy earned/spent in the camp is settled to the server
     (game-api /camp/settle) every ~20 s and on exit, with a sequence id so a retry
     is never double-applied. Unsettled amounts survive reloads in localStorage. */
  var _campUid=null, _settle={busy:null, inflight:null}, _bk={};
  // what the camp's Energy went on / came from since the last settlement (shown in the Energy ledger)
  function _tmBk(label, v){ v=Number(v)||0; if(!v) return; _bk[label]=Math.round(((_bk[label]||0)+v)*100)/100; }
  function _campKey(uid){ uid=uid||_campUid; return uid?('tmCampPending_'+uid):null; }
  function _savePending(){ var k=_campKey(); if(k) lsSet(k,{pending:Math.round(_localEnergy*100)/100, inflight:_settle.inflight||null, bk:_bk, at:Date.now()}); }
  function _anyLivePlayer(){ try{ return global.cfgGame&&global.cfgGame.getPlayer&&global.cfgGame.getPlayer(); }catch(e){ return null; } }
  function _settleCamp(){
    if(_settle.busy) return _settle.busy;
    var api=global.cfgGame&&global.cfgGame._api, uid=_campUid;
    if(!api||!uid||!/^sb_/.test(String(uid))) return Promise.resolve(null);      // guests / legacy accounts stay local
    var inf=_settle.inflight || (Math.abs(_localEnergy)>=0.01 ? {seq:'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,7), amt:Math.round(_localEnergy*100)/100, bk:_bk, plotId:(S&&S.profile&&S.profile.plotId)||null} : null);
    if(inf && !_settle.inflight) _bk={};
    if(!inf) return Promise.resolve(null);
    _settle.inflight=inf; _savePending();
    _settle.busy=api.post('/camp/settle',{userId:uid, net:inf.amt, seq:inf.seq, breakdown:inf.bk||{}, plotId:inf.plotId||null}).then(function(r){
      if(!r||!r.ok) throw new Error((r&&r.error)||'settle failed');
      _settle.inflight=null; _localEnergy=Math.round((_localEnergy-inf.amt)*100)/100;
      var lp=_anyLivePlayer(); if(lp && lp.userId===uid && isFinite(r.tm)) lp.arayaEnergyBalance=Number(r.tm);
      try{ global.cfgGame&&global.cfgGame._updateHUD&&global.cfgGame._updateHUD(); }catch(e){}
      var _capFirst=r.capped && !(global.cfgGame&&global.cfgGame._capShown&&global.cfgGame._capShown());
      if(r.capped){ try{ global.cfgGame._capNotice({paid:r.applied, banked:r.owed, source:'3D camp'}); }catch(e){} }
      if(S && S.hud){ if(_capFirst) S.hud.msg('⚖️ Daily payout allowance reached — camp earnings above it go to your 🏦 banked Energy (now ⚡'+Math.round(r.owed||0).toLocaleString()+'), paid out first when the allowance resets at 00:00 UTC. Energy Wallet → Energy Ledger shows the timer.'); if(r.shortfall>0) S.hud.msg('⚠️ Your Energy balance could not cover ⚡'+r.shortfall+' of camp spending.'); }
      _savePending(); return r;
    }).catch(function(){ return null; }).then(function(r){ _settle.busy=null; return r; });   // failures keep the same seq for the retry
    return _settle.busy;
  }
  // flush anything left over from a previous visit, even when the camp isn't open
  setInterval(function(){ try{ if(S) return; var lp=_anyLivePlayer(); if(!lp||!lp.userId) return; if(_campUid!==lp.userId){ var pd=lsGet(_campKey(lp.userId),null); if(!pd||(!pd.inflight&&Math.abs(Number(pd.pending)||0)<0.01)) return; _campUid=lp.userId; _localEnergy=Number(pd.pending)||0; _settle.inflight=pd.inflight||null; } _settleCamp(); }catch(e){} }, 30000);

  function startSession(plot){
    _localEnergy = 0; _lastEnergy = 0;
    _campUid = plot.player&&plot.player.userId||null; _settle.inflight=null;
    var _pd=lsGet(_campKey(),null); if(_pd){ _localEnergy=Number(_pd.pending)||0; _settle.inflight=_pd.inflight||null; _bk=_pd.bk||{}; }
    var THREE = global.THREE;
    var saved = lsGet(saveKey(plot), null) || {};
    // ── SURFACE CAMP ONLY (Ryan 2026-07-07): the engine renders ONE scene — the
    // sand-pit surface camp. Rock/crystal are cave-experience.html (the enhanced
    // cave), reached through the in-town gates. The old default here ('rock', and
    // force-promoting sand→rock when planks were open) is why players kept
    // spawning inside the janky in-engine rock box no matter what the save said.
    var _mineType = 'sand';
    S = {
      plot: plot, THREE: THREE, profile: null,
      inventory: saved.inventory||{}, invCount: countMap(saved.inventory||{}), bars: (saved.bars||{}), barsCount: countMap(saved.bars||{}),
      washedOre: saved.washedOre||{}, washedCount: countMap(saved.washedOre||{}), steelBars: saved.steelBars||0,
      wood: saved.wood||0, clay: saved.clay||0,
      upgrades: Object.assign({shovel:1,rope:1,stamina:1,backpack:1,boots:1,wheelbarrow:1}, saved.upgrades||{}),
      workers: saved.workers||0, oilRig: saved.oilRig||0, furnaceBuilt: !!saved.furnaceBuilt,
      drill: saved.drill||0, drillCount: Math.max(saved.drill>0?1:0, saved.drillCount||0), drillCrew: Array.isArray(saved.drillCrew)?saved.drillCrew.slice():null, jewelMeta: saved.jewelMeta||{}, deepest: saved.deepest||0, drillRunCount: saved.drillRunCount||0,
      mineType: _mineType, unlockedRock: saved.unlockedRock !== false,
      lantern: !!saved.lantern, oil: saved.oil||0, idleProfile: saved.idleProfile||null,
      savedCellDepth: (_mineType==='rock' ? (saved.rockCellDepth||null) : (_mineType==='gem' ? (saved.gemCellDepth||null) : (saved.cellDepth||null))),
      _otherCellDepth: (_mineType==='rock' ? (saved.cellDepth||{}) : (saved.rockCellDepth||{})),
      _otherCellDepth2: (saved.gemCellDepth||{}),
      reserve: (saved.reserve!=null?saved.reserve:null),
      rockReserve: (saved.rockReserve!=null?saved.rockReserve:null),
      rockDepthTier: saved.rockDepthTier||0,
      rockUnlockedCells: saved.rockUnlockedCells||{},
      sack: saved.sack||null, waterBkt: saved.waterBkt||0, seeds: saved.seeds||0,
      vault: saved.vault||{}, manualJobs: !!saved.manualJobs, resV2: !!saved.resV2, houses: saved.houses||0, houseJob: saved.houseJob||null, fuel: saved.fuel||0,
      sluice: !!saved.sluice, tracks: !!saved.tracks, facet: !!saved.facet, jewelryTable: !!saved.jewelryTable,
      cartLoad: saved.cartLoad||{}, cartPile: saved.cartPile||{}, cartTripAt: null, cartTripStartAt: null,
      cond: saved.cond||{drill:100,rig:100,sluice:100},
      xp: saved.xp||0, level: saved.level||1,
      lapidary: !!saved.lapidary, gemBot: !!saved.gemBot,
      facetJob: saved.facetJob||null, earnedTotal: saved.earnedTotal||0, idleCarry: saved.idleCarry||0,
      workerLedger: saved.workerLedger||{}, workerRoles: Array.isArray(saved.workerRoles)?saved.workerRoles:null,
      savedStamina: (saved.stamina!=null?saved.stamina:null),
      wellDug: !!saved.wellDug, furnaces: (saved.furnaces!=null?saved.furnaces:(saved.furnaceBuilt?1:0)),
      smeltJob: null, smeltJobs: (Array.isArray(saved.smeltJobs)?saved.smeltJobs:[]).concat(saved.smeltJob&&!Array.isArray(saved.smeltJobs)?[saved.smeltJob]:[]).slice(0,3), furnaceOut: saved.furnaceOut||{}, washJob: saved.washJob||null, trainJob: saved.trainJob||null, workerTier: saved.workerTier||1,
      workerJobs: Object.assign({mine:0,jeweler:0,drill:0}, saved.workerJobs||{}),
      workerSkill: Object.assign({mine:1,jeweler:1}, saved.workerSkill||{}),
      drillOre: saved.drillOre||{},
      // Gem Mine (member-only) state
      gemWarehouse: !!saved.gemWarehouse,
      gemBots: Math.min(GEM_MINE_MAX_BOTS, Math.max(0, saved.gemBots||0)),
      gemWorkers: Math.max(0, saved.gemWorkers||0),
      gemVault: saved.gemVault||{},
      gemReserve: (saved.gemReserve!=null?saved.gemReserve:null),
      gemCellDepth: saved.gemCellDepth||{},
      // Mine drone fleet state
      mineDrones: saved.mineDrones||[],   // array of { droneId, slotIndex, deployed, upgrades }
      _droneFleet: [],                    // runtime array of active mine drone AI instances
      helipadOwned: !!saved.helipadOwned, // whether the drone helipad has been purchased
      stamina: 100, cells: [], nuggets: [], trees: [], clayNodes: [],
      dusts: [], npcs: [], workerNpcs: [], saplings: [], greeted: {}, ropes: [],
      keys: {}, move: {x:0,y:0}, raf: null, disposed: false, nearBuilding: null
    };
    S.staminaMax = staminaMax(); S.stamina = (S.savedStamina!=null? Math.min(S.savedStamina, staminaMax()) : staminaMax()); S.backpackCap = backpackCap();
    S.plotMaze = _makePlotMaze(plot); // unique tunnel maze seeded from plot ID
    if(!Object.keys(S.rockUnlockedCells||{}).length && (S.rockDepthTier||0)>0){
      var seedUnlock=_passableCells(S.rockDepthTier||0), baseUnlock=_passableCells(0);
      Object.keys(seedUnlock).forEach(function(k){ if(!baseUnlock[k]) S.rockUnlockedCells[k]=true; });
    }
    _recomputeRockDepthTier();
    if(S.lapidary && !S.workerJobs.jeweler) S.workerJobs.jeweler = 1;
    S.lapidary = false;
    rebalanceWorkerJobs();
    buildOverlay();
    S.hud.msg('Loading your plot…');
    fetchProfile(plot).then(function(profile){
      // The session can be torn down (exit/switchMine) while the profile fetch is
      // in flight; without this guard we crash with "Cannot set properties of null".
      if(!S){ console.warn('[Mine3D] session ended before profile loaded — aborting init (harmless during switch/exit)'); return; }
      S.profile = profile;
      // (Ryan 2026-10-13) Deeper mines: a worker moves ~100–150 units an hour, so the old reserves (~2,600 in total) were
      // emptied in about an hour by a big crew. Sand ×15, rock ×20, crystal ×10 — a full crew now needs many sessions,
      // a small one weeks. Camps saved before this get the same multiplier on whatever ore they still have left.
      var PV=(profile.plotValue||50), SAND0=(220+Math.round(PV*3))*15, ROCK0=(400+Math.round(PV*5))*20, GEM0=(GEM_MINE_RESERVE_BASE+Math.round(PV*8))*10;
      if (!S.resV2) { if (S.reserve>0) S.reserve=Math.round(S.reserve*15); if (S.rockReserve>0) S.rockReserve=Math.round(S.rockReserve*20); if (S.gemReserve>0) S.gemReserve=Math.round(S.gemReserve*10); S.resV2=true; }
      if (S.reserve == null) S.reserve = SAND0;
      if (S.rockReserve == null) S.rockReserve = ROCK0;
      if (S.gemReserve == null) S.gemReserve = GEM0;
      S.sandReserveInit = SAND0; S.rockReserveInit = ROCK0; S.gemReserveInit = GEM0;
      S.reserveInitTotal = SAND0 + ROCK0 + GEM0;
      try {
        try{ if(global.TM3D) global.TM3D.pirate = !!(S.profile && S.profile.ocean); }catch(_){}   // seafloor crews are pirates
        buildScene();
        if (S && S.profile && S.profile.ocean && S.mineType==='sand') { try{ _oceanize(); }catch(oe){ console.warn('[Mine3D] ocean theme failed', oe); } }
      } catch(e) {
        console.error('[Mine3D] buildScene failed:', e);
        if (S && S.hud) S.hud.msg('⚠️ 3D scene failed to load – tap exit & re-enter (' + (e.message||e) + ')');
        return;
      }
      // Restore additional furnace meshes for saves with multiple furnaces
      if (S.furnaces > FURNACE_MAX) S.furnaces = FURNACE_MAX;
      if (S.furnaces > 1) { for (var fi=1; fi<S.furnaces; fi++) _addExtraFurnaceMesh(fi); }
      // Restore additional drill meshes for saves with multiple drills
      if ((S.drillCount||0) > 1) { for (var di=1; di<S.drillCount; di++) _addExtraDrillMesh(di); }
      try { _relocateBlockedTrees(); } catch (_) {}
      applyIdle();               // "while you were away" income
      S.hud.refresh();
      S.hud.msg('Plot value ⚡' + profile.plotValue + ' · ' + profile.minerals.length + ' minerals · depth to ' + (profile.maxDepth + (S.upgrades.rope-1)*2) + 'm');
      maybeTutorial();
      loop();
    }).catch(function(e){
      console.error('[Mine3D] startup error:', e);
      if (S && S.hud) S.hud.msg('⚠️ Mine failed to start – tap exit & try again');
    });
  }

  function countMap(m){ return Object.keys(m||{}).reduce(function(s,k){return s+m[k];},0); }
  function backpackCap(){ if(!S) return 40; return 30 + S.upgrades.backpack*10 + ((S.upgrades.wheelbarrow||1)-1)*20; }
  function staminaMax(){ return 100 + (S?S.upgrades.stamina-1:0)*25; }
  function digCost(){
    var base = Math.max(3, 6 - (S.upgrades.shovel-1));
    var depthF = 1 + Math.min(1.5, (S.miner ? Math.max(0,-S.miner.position.y) : 0) / 8);
    var loadF  = 1 + (S.invCount / Math.max(1, S.backpackCap)) * 0.5;
    return Math.ceil(base * depthF * loadF);
  }
  function digYield(){ return 1 + Math.floor((S.upgrades.shovel-1)/2); }
  function maxDepthReach(){ return S.profile.maxDepth + (S.upgrades.rope-1)*2; }
  function assignedWorkers(){ return (S.workerJobs.mine||0) + (S.workerJobs.jeweler||0) + (S.workerJobs.drill||0); }
  function unassignedWorkers(){ return Math.max(0,(S.workers||0)-assignedWorkers()); }
  function hasJeweler(){ return (S.workerJobs.jeweler||0)>0; }
  // Each worker keeps their own post. Roles used to be handed out by position in the crew list
  // (miners first, then jewelers, then drill hands), so hiring one more miner shifted everybody
  // along — a drill hand would suddenly walk off to dig. Now every worker has a remembered role
  // and only the workers whose role must change (counts changed) are re-assigned.
  function _syncWorkerRoles(){
    var n=S.workers||0, want={mine:S.workerJobs.mine||0, jeweler:S.workerJobs.jeweler||0, drill:S.workerJobs.drill||0};
    var sig=n+'|'+want.mine+'|'+want.jeweler+'|'+want.drill;
    if(S._roleSig===sig && Array.isArray(S.workerRoles) && S.workerRoles.length===n) return;
    var R=(Array.isArray(S.workerRoles)?S.workerRoles.slice(0,n):[]);
    while(R.length<n) R.push(null);
    var have={mine:0,jeweler:0,drill:0};
    for(var i=0;i<n;i++){ var r=R[i]; if(r && want[r]!=null && have[r]<want[r]) have[r]++; else R[i]=null; }   // keep posts that still exist
    ['drill','jeweler','mine'].forEach(function(role){ for(var j=0;j<n && have[role]<want[role];j++){ if(R[j]==null){ R[j]=role; have[role]++; } } });
    for(var k=0;k<n;k++) if(R[k]==null) R[k]='idle';
    S.workerRoles=R; S._roleSig=sig;
  }
  function workerRoleByIndex(i){
    if(!S) return 'idle';
    _syncWorkerRoles();
    return (S.workerRoles && S.workerRoles[i]) || 'idle';
  }
  function _stableStationOffset(index,spread){
    var ang=(index+1)*2.399963229728653, radius=spread*(index%2===0?0.18:0.34);
    return {x:Math.cos(ang)*radius, z:Math.sin(ang)*radius};
  }
  function _taskHasLiveMotion(task){
    if(task==='idle') return false;
    if(task==='sluice') return !!(S && S.sluice && S.fuel>0 && S.washJob);
    if(task==='winch') return !!(S && S.tracks && S.cartTripAt && S.cartTripAt>Date.now());
    if(task==='drill') return !!(S && S.drill>0 && (S.workerJobs.drill||0)>0 && (S.cond.drill||100)>25);
    return true;
  }
  function _stationAnchor(kind){
    if(!S||!S.gridInfo) return {x:0,z:0,face:0};
    var h=S.gridInfo.half, b=S.buildings||{};
    var anchors=S.workAnchors||{};
    if(anchors[kind]) return anchors[kind];
    if(kind==='mine') return {x:0,z:0,face:Math.PI};
    if(kind==='facet'){ var f=b.facet?b.facet.position:{x:3.4,z:-(h+8.6)}; return {x:f.x+0.92,z:f.z+0.26,face:-Math.PI/2}; }
    if(kind==='jewelry'){ var j=b.jewelry?b.jewelry.position:{x:5.8,z:-(h+8.6)}; return {x:j.x+1.02,z:j.z,face:-Math.PI/2}; }
    if(kind==='drill'){ var d=b.drill?b.drill.position:{x:h+5,z:-(h+4)}; return {x:d.x+0.95,z:d.z+1.32,face:Math.PI}; }
    if(kind==='sluice'){ var s=b.sluice?b.sluice.position:{x:-(h+6.4),z:h+7.2}; return {x:s.x-0.92,z:s.z+0.75,face:0.65}; }
    if(kind==='winch'){ var p=b.portal?b.portal.position:{x:-(h+14),z:h+6}; return {x:p.x+1.35,z:p.z+0.55,face:-Math.PI/2}; }
    if(kind==='merchant'){ var m={x:h+3.4,z:2.2}; return {x:m.x,z:m.z-1.2,face:Math.PI}; }
    if(kind==='store'){ var sf=_keeperSpot('store')||_frontOf(-(h+9),2,0.9,4.9); return {x:sf.x,z:sf.z,face:sf.face}; }   // behind the counter
    if(kind==='bank'){ var bf=_keeperSpot('bank'); return bf?{x:bf.x,z:bf.z,face:bf.face}:{x:1.2,z:-(h+8.4),face:0}; }
    if(kind==='conductor'){ return {x:-(h+1.6),z:-(h+10.6),face:0.4}; }
    var roam=[[-h-4,-(h+12)],[2.5,-(h+6.5)],[-h+3,h+3],[h+4,5]];
    var rp=roam[Math.floor(Math.random()*roam.length)];
    return {x:rp[0],z:rp[1],face:0};
  }
  function _workerTaskFor(role,index,now){
    if(role==='mine'){
      if(S.tracks && S.mineType==='rock' && S.cartTripAt && S.cartTripAt>now && (index%3===0)) return 'winch';
      if(S.sluice && S.washJob && S.fuel>0 && (index%3===1)) return 'sluice';
      return 'mine';
    }
    if(role==='jeweler'){
      // One cutter at the faceting machine / GEM BOT, up to two setters at the jewelry table, and
      // whoever has nothing to work on goes down to the sand pit to dig for the gems they need.
      var rank=_jewelerRank(index), st=_jewelerSupply(), hasFacet=!!(S.facet||S.gemBot), canSet=!!(S.jewelryTable && st.cut>0 && st.bars>0), canCut=hasFacet && st.rough>0;
      var order=[]; if(canCut) order.push('facet'); if(canSet){ order.push('jewelry'); order.push('jewelry'); }
      if(rank<order.length) return order[rank];
      if((S.reserve||0)>0) return 'prospect';
      // sand pit worked out: spare jewelers go underground — the rock mine for gold & silver, and
      // for members the crystal cavern tunnels for gemstones (they alternate when both are open)
      var rockOk=!!(S.unlockedRock && (S.rockReserve||0)>0), gemOk=!!(isMemberInMine() && (S.gemReserve||0)>0 && !((S.rockReserve||0)>0));
      if(gemOk && (!rockOk || (rank-order.length)%2===1)) return 'crystal';
      if(rockOk) return 'rockmine';
      if(gemOk) return 'crystal';
      return 'idle';
    }
    if(role==='drill') return 'drill';
    return 'idle';
  }
  /* Drill depth follows a curve: every run bores a little deeper (rarer minerals), but the gains
     flatten out toward a ceiling set by the drill's tier — upgrade the drill to reach deeper. */
  function _drillDepthNow(){ var runs=S.drillRunCount||0, tier=S.drill||1; return 4+Math.floor(tier*1.5)+Math.round((6+tier*3)*(1-Math.exp(-runs/120))); }
  // (Ryan 2026-10-13) a rock mine that's still boarded up is NOT "depleted": if there are 10 wood the miners pry it open and
  // go dig there; only with no wood (or a mined-out rock seam) do they fall back to crewing the drills.
  function _allMinesDepleted(){ var rockLeft=(S.rockReserve==null || S.rockReserve>0), rockUsable=rockLeft && (S.unlockedRock || (S.wood||0)>=10);
    return (S.reserve||0)<=0 && !rockUsable && (!isMemberInMine() || (S.gemReserve||0)<=0); }
  function _isDrillHand(i){ return workerRoleByIndex(i)==='drill' || !!(S._drillHands && S._drillHands[i]); }
  // 0,1,2… among the workers whose role is jeweler (stable: roles are remembered per worker)
  function _jewelerRank(index){ var r=0; for(var i=0;i<index;i++) if(workerRoleByIndex(i)==='jeweler') r++; return r; }
  function workerTarget(role,index){
    var task=_workerTaskFor(role,index,Date.now());
    if(task==='jewelry' || task==='facet'){
      // one seat each — two setters sit side by side along the table, never on top of each other
      var a0=_stationAnchor(task), seat=0;
      if(task==='jewelry'){ var before=0; for(var i=0;i<index;i++) if(workerRoleByIndex(i)==='jeweler' && _workerTaskFor('jeweler',i,Date.now())==='jewelry') before++; seat=before; }
      if(task==='jewelry' && seat>=1){
        // second jeweler: on the LONG side of the table, at 90° to the first one on the short end
        var jt=S.buildings&&S.buildings.jewelry?S.buildings.jewelry.position:{x:a0.x-1.02,z:a0.z};
        return { x:jt.x+0.15, z:jt.z+0.78, task:task, face:Math.PI };
      }
      return { x:a0.x, z:a0.z, task:task, face:a0.face||0 };
    }
    if(task==='rockmine' || task==='crystal'){
      var pb=S.buildings&&(task==='crystal'?S.buildings.gemportal:S.buildings.portal);
      if(pb){ var pe=_bLocal(pb,(index%3-1)*0.5,1.4); return { x:pe.x, z:pe.z, task:task, face:pe.face||0 }; }
    }
    if(task==='prospect'){ var pa=Math.random()*Math.PI*2, pr=0.8+Math.random()*((S.gridInfo?S.gridInfo.half:5.6)*0.5); return { x:Math.cos(pa)*pr, z:Math.sin(pa)*pr, task:'prospect', face:0 }; }
    var a=_stationAnchor(task), spread=task==='mine'?1.8:(task==='idle'?2.2:0.45);
    var off=task==='idle'?{x:(Math.random()-0.5)*spread,z:(Math.random()-0.5)*spread}:_stableStationOffset(index,spread);
    return { x:a.x+off.x, z:a.z+off.z, task:task, face:a.face||0 };
  }
  function rebalanceWorkerJobs(){
    var total = S.workers||0;
    var mine = Math.max(0,S.workerJobs.mine||0), jew = Math.max(0,S.workerJobs.jeweler||0), drill = Math.max(0,S.workerJobs.drill||0);
    // (Ryan 2026-10-16) 3 jewelers max: 2 at the jewelry table + 1 at the cutting wheel — anyone extra goes back to mining
    if(jew>JEWELER_SEATS){ mine+=jew-JEWELER_SEATS; jew=JEWELER_SEATS; }
    if(mine+jew+drill<=total){ S.workerJobs.mine=mine; S.workerJobs.jeweler=jew; S.workerJobs.drill=drill; return; }
    // more posts than workers: take them off the sand pit first, keep specialist posts (drill, jeweler)
    var overflow = (mine+jew+drill)-total;
    if(mine>=overflow){ mine-=overflow; overflow=0; } else { overflow-=mine; mine=0; }
    if(overflow>0){ if(jew>=overflow){ jew-=overflow; overflow=0; } else { overflow-=jew; jew=0; } }
    if(overflow>0) drill=Math.max(0,drill-overflow);
    S.workerJobs.mine=mine; S.workerJobs.jeweler=jew; S.workerJobs.drill=drill;
  }
  function fmtClock(ms){
    var sec=Math.max(0,Math.ceil(ms/1000)), m=Math.floor(sec/60), s=sec%60;
    return m+':'+(s<10?'0':'')+s;
  }
  function finishWashJob(j){
    if(!j) return;
    Object.keys(j.items||{}).forEach(function(k){ S.washedOre[k]=(S.washedOre[k]||0)+j.items[k]; });
    S.washedCount=countMap(S.washedOre);
  }
  // Smelted bars cool on the table beside the furnace until you collect them.
  function finishSmeltJob(j){
    if(!j) return;
    S.furnaceOut=S.furnaceOut||{};
    Object.keys(j.items||{}).forEach(function(k){ S.furnaceOut[k]=(S.furnaceOut[k]||0)+j.items[k]; });
    if(j.steel) S.furnaceOut.__steel=(S.furnaceOut.__steel||0)+j.steel;
    _renderFurnaceTable();
  }
  function _furnaceOutCount(){ var o=S.furnaceOut||{}; return Object.keys(o).reduce(function(t,k){ return t+(o[k]||0); },0); }
  function collectFurnaceBars(){
    var o=S.furnaceOut||{}, n=_furnaceOutCount(); if(!n){ S.hud.msg('No bars waiting on the furnace table'); return; }
    Object.keys(o).forEach(function(k){ if(k==='__steel') S.steelBars=(S.steelBars||0)+o[k]; else S.bars[k]=(S.bars[k]||0)+o[k]; });
    S.furnaceOut={}; S.barsCount=countMap(S.bars); _renderFurnaceTable(); persist(); S.hud.refresh();
    S.hud.msg('🧱 Collected '+n+' bar'+(n>1?'s':'')+' from the furnace table — they\'re in your materials (store them in the bank vault or build with them)');
    try{ if(S.el&&S.el.panel&&S.el.panel.style.display!=='none') openBuilding('furnace'); }catch(e){}
  }
  function _renderFurnaceTable(){
    var t=S._furnaceTable; if(!t) return; var THREE=S.THREE;
    while(t.userData.bars.length){ var m=t.userData.bars.pop(); t.remove(m); }
    var o=S.furnaceOut||{}, i=0, COL={ copper:0xc8743a, iron:0x8a8f96, silver:0xd8dde4, goldflk:0xffcf3a, goldnug:0xffc21a, __steel:0x6f7a86 };
    Object.keys(o).forEach(function(k){ for(var n=0;n<Math.min(o[k],24);n++,i++){ if(i>=48) return;
      var c=COL[k]||0xc0a060, mat=new THREE.MeshStandardMaterial({color:c,metalness:0.85,roughness:0.28,emissive:c,emissiveIntensity:0.08});
      var bar=new THREE.Mesh(new THREE.BoxGeometry(0.26,0.07,0.11),mat); var layer=Math.floor(i/12), slot=i%12;
      bar.position.set(-0.45+(slot%4)*0.3, 0.9+layer*0.075, -0.2+Math.floor(slot/4)*0.2); bar.rotation.y=(layer%2)*0.08; bar.castShadow=true;
      bar.userData={kind:'furnacebars'}; t.add(bar); t.userData.bars.push(bar); } });
    if(S._furnaceTableLabel) S._furnaceTableLabel.visible=i>0;
  }
  function finishTrainJob(){
    S.trainJob=null; S.workers++; S.workerJobs.mine=(S.workerJobs.mine||0)+1; rebalanceWorkerJobs(); persist(); S.hud.refresh();
    S._fromTrain=(S._fromTrain||0)+1;   // the new hand steps off the train (see _reconcileWorkers)
    S.hud.msg('🚂 The train rolled back into town — your new worker is on the job!');
  }
  function renderJobClocks(){
    if(!S||!S.el||!S.el.timers) return;
    var now=Date.now(), jobs=[];
    if(S.washJob) jobs.push({label:'🧺 Wash '+fmtClock(S.washJob.readyAt-now), bld:'sluice'});
    _sj().forEach(function(j,i){ if(j) jobs.push({label:'🔥 Furnace '+(i+1)+' '+fmtClock(j.readyAt-now), bld:'furnace'}); });
    if(S.trainJob) jobs.push({label:'🚂 Train '+fmtClock(S.trainJob.returnAt-now), bld:'train'});
    if(S.cartTripAt&&S.cartTripAt>now) jobs.push({label:'🛤️ Cart '+fmtClock(S.cartTripAt-now), bld:'portal'});
    var tc=S.el.timers;
    if(!jobs.length){tc.style.display='none';tc.innerHTML='';return;}
    tc.style.display='block';
    var CHIP='padding:4px 9px;border-radius:999px;background:rgba(6,8,12,.88);border:1px solid rgba(255,216,107,.38);color:#ffd86b;font-weight:700;white-space:nowrap;font-size:12px;';
    var html='';
    jobs.forEach(function(j){
      var b=S.buildings&&S.buildings[j.bld];
      if(b&&S.camera&&S.canvas){
        var sc=_project3D(b.position,4.0);
        if(sc.inFront){
          html+='<span style="position:absolute;left:'+sc.x+'px;top:'+sc.y+'px;transform:translateX(-50%);'+CHIP+'">'+j.label+'</span>';
          return;
        }
      }
      // fallback: stack at top-center
      html+='<span style="'+CHIP+'margin:2px;">'+j.label+'</span>';
    });
    tc.innerHTML=html;
  }
  function _project3D(worldPos,yOffset){
    var THREE=S.THREE;
    var v=new THREE.Vector3(worldPos.x,worldPos.y+(yOffset||3.5),worldPos.z);
    v.project(S.camera);
    var r=S.canvas.getBoundingClientRect();
    return {
      x:Math.round((v.x*0.5+0.5)*r.width),
      y:Math.round((-v.y*0.5+0.5)*r.height),
      inFront:v.z<1
    };
  }

  /* Report what is built in this camp to the server (counted toward plot value,
     capped by real mining work). Throttled to once a minute; forced on exit. */
  function reportCamp(force){
    try{
      if(!S||!S.plot||!S.plot.player||!global.cfgGame||!global.cfgGame._api) return;
      var now=Date.now(); if(!force && S._campReportAt && now-S._campReportAt<180000) return; S._campReportAt=now;
      global.cfgGame._api.post('/plot/camp-report',{userId:S.plot.player.userId,plotId:S.plot.plotId,camp:{
        furnaces:S.furnaces||(S.furnaceBuilt?1:0), furnaceBuilt:!!S.furnaceBuilt, drill:S.drill||0, drillCount:S.drillCount||0, sluice:!!S.sluice, facet:!!S.facet,
        gemBot:!!S.gemBot, jewelryTable:!!S.jewelryTable, houses:S.houses||0, oilRig:S.oilRig||0, helipadOwned:!!S.helipadOwned, wellDug:!!S.wellDug,
        tracks:!!S.tracks, workers:S.workers||0,
        // mine audit (Ryan 2026-10-13): what's left in each mine + crew, so the admin can see real depletion over time
        audit:{ sand:S.reserve||0, rock:(S.rockReserve==null?null:S.rockReserve), gem:S.gemReserve||0, sandInit:S.sandReserveInit||null, rockInit:S.rockReserveInit||null, gemInit:S.gemReserveInit||null, totalInit:S.reserveInitTotal||null,
          rockOpen:!!S.unlockedRock, member:!!isMemberInMine(), jobs:S.workerJobs||{}, drills:S.drillCount||0, houses:S.houses||0, level:S.level||1 } }}).catch(function(){});
    }catch(_){}
  }
  /* Idle output tapers as this plot's mines are worked out (finite ground, like a real claim). */
  /* (Ryan 2026-10-15) What's left in each of this camp's three mines, in plain words. These are the 3D camp's own
     mines — separate from the 2D map's surface pit (auto-mining), which can be worked out while the camp still has ore. */
  function _groundLeftHtml(compact){
    var mem=isMemberInMine(), sand=Math.max(0,S.reserve||0), rock=S.rockReserve==null?null:Math.max(0,S.rockReserve), gem=Math.max(0,S.gemReserve||0);
    var row=function(ic,name,left,init,state,col){ var pct=init>0&&left!=null?Math.max(0,Math.min(100,left/init*100)):(left?100:0);
      return '<div style="margin:5px 0"><div style="display:flex;gap:6px;align-items:baseline"><span>'+ic+' <b>'+name+'</b></span><span style="margin-left:auto;font-weight:800;color:'+(left?'#ffd86b':'#ff8a7a')+'">'+(left==null?'—':left.toLocaleString())+(init?' <span style="color:#889;font-weight:400">/ '+init.toLocaleString()+'</span>':'')+'</span></div>'
        +'<div style="height:6px;background:rgba(255,255,255,.08);border-radius:4px;overflow:hidden;margin:2px 0"><div style="height:100%;width:'+pct.toFixed(1)+'%;background:'+col+'"></div></div>'
        +(compact?'':'<div style="color:#99a;font-size:11px">'+state+'</div>')+'</div>'; };
    var sandSt=sand>0?'Being dug now — your miners work the pit first.':'✅ Mined out.';
    var rockSt=rock===0?'✅ Mined out.':!S.unlockedRock?(sand>0?'🔒 Opens when the sand pit is mined out (then 10 🪵 to pry the planks off).':'🪵 Ready to open — 10 🪵 wood pries the planks off.'):(sand>0?'Open (developer access) — crews go here once the sand pit is done.':'Being mined now.');
    var gemSt=gem===0?'✅ Mined out.':(!mem?'⭐ <b>Members only</b> — this ore is here, but only members can mine the crystal mine.':((rock||0)>0?'🔒 Opens when the rock mine is mined out.':'Being mined now.'));
    return '<div style="font-size:12.5px;color:#dde">'
      +row('⛏️','Sand pit',sand,S.sandReserveInit||0,sandSt,'#e0b467')
      +row('⛰️','Rock mine',rock,S.rockReserveInit||0,rockSt,'#9fb3c8')
      +row('💎','Crystal mine'+(mem?'':' ⭐'),gem,S.gemReserveInit||0,gemSt,mem?'#c79bff':'#6a5a80')
      +(compact?'':'<div style="color:#889;font-size:11px;margin-top:4px">Units = pieces of ore/minerals still in the ground. Every dig by you, a worker, a drill or a drone takes one out. These are this 3D camp\'s own mines; the plot\'s <b>surface pit</b> on the 2D map (used by auto-mining) is counted separately, so it can read 0% while the camp still has ore.</div>')
      +'</div>';
  }
  function reserveTaper(){
    if(!S||!S.reserveInitTotal) return 1;
    var left=Math.max(0,(S.reserve||0)+(S.rockReserve||0)+(S.gemReserve||0)), f=Math.min(1,left/S.reserveInitTotal);
    return f<=0?0:(0.2+0.8*f);
  }
  function persist(){
    if(S && S._noPersist) return;
    reportCamp(false);
    var _isSand=S.mineType==='sand';
    var _isGem=S.mineType==='gem';
    var _cellDepth = _isSand ? S.cellDepth : (_isGem ? S._otherCellDepth2 : S._otherCellDepth);
    var _rockCellDepth = _isSand ? S._otherCellDepth : (_isGem ? S._otherCellDepth : S.cellDepth);
    var _gemCellDepth = _isGem ? S.cellDepth : (S.gemCellDepth||{});
    _savePending();
    var _prevSave=lsGet(saveKey(S.plot),null)||{};
    lsSet(saveKey(S.plot), Object.assign(_prevSave, { debitsApplied:S.debitsApplied||[], houseJob:S.houseJob||null, manualJobs:!!S.manualJobs, resV2:!!S.resV2, inventory:S.inventory, bars:S.bars, washedOre:S.washedOre, steelBars:S.steelBars, wood:S.wood, clay:S.clay, upgrades:S.upgrades, workers:S.workers, workerJobs:S.workerJobs, workerSkill:S.workerSkill, oilRig:S.oilRig, furnaceBuilt:S.furnaceBuilt, drill:S.drill, drillCount:S.drillCount||0, drillCrew:S.drillCrew||null, jewelMeta:S.jewelMeta||{}, deepest:S.deepest, drillRunCount:S.drillRunCount||0, mineType:S.mineType, unlockedRock:S.unlockedRock, lantern:S.lantern, oil:S.oil, cellDepth:_cellDepth, rockCellDepth:_rockCellDepth, gemCellDepth:_gemCellDepth, reserve:S.reserve, rockReserve:S.rockReserve, rockDepthTier:S.rockDepthTier, rockUnlockedCells:S.rockUnlockedCells||{}, sack:S.sack||null, waterBkt:S.waterBkt, seeds:S.seeds, vault:S.vault, houses:S.houses, fuel:S.fuel, sluice:S.sluice, tracks:S.tracks, facet:S.facet, jewelryTable:S.jewelryTable, cartLoad:S.cartLoad, cartPile:S.cartPile, cond:S.cond, xp:S.xp, level:S.level, lapidary:S.lapidary, gemBot:S.gemBot, facetJob:S.facetJob, earnedTotal:S.earnedTotal, idleCarry:S.idleCarry||0, stamina:S.stamina, wellDug:S.wellDug, furnaces:S.furnaces, smeltJobs:S.smeltJobs||[], furnaceOut:S.furnaceOut||{}, washJob:S.washJob, trainJob:S.trainJob, workerTier:S.workerTier, drillOre:S.drillOre||{}, gemReserve:S.gemReserve, gemWarehouse:S.gemWarehouse, gemBots:S.gemBots, gemWorkers:S.gemWorkers, gemVault:S.gemVault, workerLedger:S.workerLedger||{}, workerRoles:S.workerRoles||null, mineDrones:S.mineDrones||[], helipadOwned:S.helipadOwned||false, idleProfile:(S.idleProfile=_idleProfileNow()), reserveInitTotal:S.reserveInitTotal||0, idleAt: Date.now() }));
  }

  /* ── Idle accrual (workers + oil rig) ── */
  function applyIdle(){
    var saved = lsGet(saveKey(S.plot), null);
    if (!saved || !saved.idleAt) return;
    var elapsed = Math.min(24*3600*1000, Date.now() - saved.idleAt) / 1000; // cap 24h, seconds
    // Signed-in accounts: the server pays idle Energy for every camp (/camp/idle-collect, one clock for
    // all devices). Here we only age machines, burn fuel and finish jobs.
    var serverPays = !!(S.plot && S.plot.player && /^sb_/.test(String(S.plot.player.userId||'')));
    var hrs = elapsed/3600;
    // Global upgrades (Processing Mill, Conveyor, …) boost idle output of every camp.
    var gMult = 1; try { gMult = (global.cfgGame && global.cfgGame._globalUpgradeMult) ? Number(global.cfgGame._globalUpgradeMult()) || 1 : 1; } catch(_){ gMult = 1; }
    var idleRatePerMin = mineRatePerMin() * gMult;   // taper + market multiplier are inside
    if (S.sluice) S.fuel = Math.max(0, S.fuel - hrs);
    ['rig','sluice'].forEach(function(m){ var owned = m==='rig'?S.oilRig:(S.sluice?1:0); if(owned) S.cond[m]=Math.max(15, (S.cond[m]||100) - hrs*2); });
    var totalIdle = Math.max(0, (S.idleCarry||0) + idleRatePerMin * (elapsed/60));
    var gained = Math.floor(totalIdle);
    S.idleCarry = totalIdle - gained;
    if (serverPays){ S.idleCarry = 0; var _ip=S.plot && S.plot._idlePaid; if(_ip && _ip.earned>0) S.hud.msg('💤 While away this camp earned ⚡'+Math.round(_ip.earned)+' ('+_ip.hours.toFixed(1)+' h) — paid to your balance'); }
    else if (gained > 0){ _tmBk('Idle while away', gained); _localEnergy += gained; S.earnedTotal=(S.earnedTotal||0)+gained; creditServer(gained, 'idle'); S.hud.msg('💤 While away: +⚡' + gained + ' (after worker wages)'); }
    else if (!serverPays && S.workers>0){ S.hud.msg('💤 While away: workers earned ⚡0 after wages — assign more miners or upgrade skills'); }
    if (S.washJob && Date.now()>=S.washJob.readyAt){ finishWashJob(S.washJob); S.washJob=null; }
    (S.smeltJobs||[]).forEach(function(j,i){ if(j && Date.now()>=j.readyAt){ finishSmeltJob(j); S.smeltJobs[i]=null; } });
    if (S.trainJob){ var _tmax=hireTrainMs((S.workers||0)+1), _sent=S.trainJob.returnAt-(S.trainJob.total||0); if(S.trainJob.total>_tmax){ S.trainJob.total=_tmax; S.trainJob.returnAt=Math.min(S.trainJob.returnAt,_sent+_tmax); } }
    if (S.trainJob && Date.now()>=S.trainJob.returnAt){ S.trainJob=null; S.workers++; S.workerJobs.mine=(S.workerJobs.mine||0)+1; }
    rebalanceWorkerJobs();
    // ── Drill: idle ore generation requires an assigned worker + fuel ──────────
    if (S.drill > 0 && (S.workerJobs.drill||0) > 0 && (S.cond.drill||100) > 25) {
      var drillFuelRate = 0.5 * S.drill; // fuel per hour per drill tier
      var fuelAvail = Math.min(S.fuel||0, hrs * drillFuelRate);
      var actualDrillHrs = drillFuelRate > 0 ? fuelAvail / drillFuelRate : 0;
      S.fuel = Math.max(0, (S.fuel||0) - fuelAvail);
      // Random breakdown: ~8% chance per hour the drill ran
      if (actualDrillHrs > 0) {
        S.cond.drill = Math.max(15, (S.cond.drill||100) - actualDrillHrs * 2.5);
        if (Math.random() < actualDrillHrs * 0.08) {
          var dmg = Math.floor(Math.random() * 35 + 15);
          S.cond.drill = Math.max(15, S.cond.drill - dmg);
        }
      }
      // Generate ore from drill (capped at 20 pieces to avoid overflow)
      var drillPaidByServer = serverPays && saved.idleProfile && saved.idleProfile.drill > 0;
      if (actualDrillHrs > 0 && (S.cond.drill||100) > 25 && S.profile && !drillPaidByServer) {
        var drillCondF = (S.cond.drill||100) / 100;
        var oreCount = Math.min(20, Math.round(actualDrillHrs * S.drill * 2 * drillCondF));
        var drillDepth = _drillDepthNow(); // deeper with each run, flattening toward the tier ceiling
        S.drillOre = S.drillOre || {};
        for (var doi = 0; doi < oreCount; doi++) {
          var drillRnd = mulberry32(hashSeed('drill|'+doi+'|'+S.profile.plotId+'|'+(saved.idleAt||0)));
          var dm = rollDig(S.profile, drillDepth, drillRnd);
          if (dm && dm.id !== 'gravel') S.drillOre[dm.id] = (S.drillOre[dm.id]||0) + 1;
        }
        var drillOreTotal = countMap(S.drillOre);
        if (oreCount > 0) S.hud.msg('⛏️ Drill generated '+oreCount+' ore while away — collect it at the drill station!');
        if ((S.cond.drill||100) < 40) S.hud.msg('🔧 The drill broke down (condition '+Math.round(S.cond.drill||100)+'%) — repair it!');
      } else if (S.drill > 0 && (S.workerJobs.drill||0) > 0 && (S.fuel||0) <= 0) {
        S.hud.msg('⛽ Drill ran out of fuel while you were away — refuel at the furnace!');
      }
    } else if (S.drill > 0 && (S.cond.drill||100) > 25) {
      // Drill degradation even without worker (sitting unused)
      S.cond.drill = Math.max(15, (S.cond.drill||100) - hrs * 0.5);
    }
    // ── Gem Bots: idle cut gem production ─────────────────────────────────────
    if(S.gemWarehouse && (S.gemBots||0)>0 && (S.gemWorkers||0)>0){
      var activeBots=_activeBotCount();
      var cutsProduced=Math.floor(hrs * activeBots * GEM_MINE_BOT_CUTS_PER_HOUR);
      // Worker wages: ARAYA Energy (⚡) per minute * minutes elapsed
      var wagesOwed=Math.min(Math.floor((S.gemWorkers||0) * GEM_MINE_WORKER_WAGE_PER_MIN * (elapsed/60)), Math.floor(cutsProduced * gemCutAvg() * COST_SHARE_MAX));   // never more than a quarter of what they cut
      if(wagesOwed>0){ _localEnergy-=wagesOwed; _tmBk('Gem worker wages', -wagesOwed); }
      // Generate random cut gems from GEM_MINE_RAW_IDS
      if(cutsProduced>0){
        var gemKeys=GEM_MINE_RAW_IDS.map(function(id){return 'cut_'+id;});
        var gemRnd=mulberry32(hashSeed('gembots|'+(saved.idleAt||0)+'|'+(S.gemBots||0)));
        for(var gi=0;gi<cutsProduced;gi++){
          var gk=gemKeys[Math.floor(gemRnd()*gemKeys.length)];
          S.gemVault[gk]=(S.gemVault[gk]||0)+1;
        }
        S.hud.msg('💎 Gem bots cut '+cutsProduced+' stones while away! Collect at the Warehouse.');
      } else {
        S.hud.msg('💎 No complete cuts yet — no wages charged.');
      }
    }
  }

  /* ── DOM overlay + HUD ── */
  function buildOverlay(){
    var o = document.createElement('div');
    o.id = 'cfg-mine3d';
    o.style.cssText = 'position:fixed;inset:0;z-index:100000;background:#0b0a12;overflow:hidden;font-family:system-ui,sans-serif;';
    o.style.touchAction='none'; o.style.webkitUserSelect='none'; o.style.userSelect='none';
    ['dblclick','gesturestart','gesturechange'].forEach(function(ev){ o.addEventListener(ev,function(e){ e.preventDefault(); },{passive:false}); });
    o.innerHTML =
      // Compact HUD for phones (portrait or short landscape)
      '<style>' +
        '#cfg-mine3d button{touch-action:manipulation;}' +
        '#cfg-m3d-corner{position:absolute;top:calc(10px + env(safe-area-inset-top,0px));right:calc(10px + env(safe-area-inset-right,0px));z-index:45;display:flex;gap:6px;align-items:center;pointer-events:auto;}' +
        '#cfg-m3d-exit{width:34px;height:34px;border-radius:50%;background:rgba(160,40,55,.92);color:#fff;border:0;font-weight:800;font-size:15px;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.5);}' +
        '#cfg-m3d-bug{width:34px;height:34px;border-radius:50%;background:rgba(10,10,14,.85);border:1px solid rgba(255,220,150,.35);font-size:16px;cursor:pointer;padding:0;line-height:1;}' +
        '#cfg-m3d-hud{padding-right:84px;box-sizing:border-box;}' +
        '#cfg-mine3d,#cfg-mine3d *{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;}#cfg-mine3d input,#cfg-mine3d textarea{-webkit-user-select:text;user-select:text;}#cfg-m3d-joy{touch-action:none;}' +
        '#cfg-mine3d.tm-panel-open #cfg-m3d-joy,#cfg-mine3d.tm-panel-open #cfg-m3d-rbtns,#cfg-mine3d.tm-panel-open .nipple,#cfg-mine3d.tm-panel-open .collection,#cfg-mine3d.tm-panel-open #cfg-m3d-corner{display:none!important;}' +
        '@media (max-width:760px),(max-height:520px){' +
          /* Ryan 2026-10-14: clean 2-row phone HUD — row 1: ⚙️ 🛒 · depth · mine level (clear of the ✕); row 2: one scrollable line of pills */
          '#cfg-m3d-hud{top:max(6px,env(safe-area-inset-top))!important;left:6px!important;right:6px!important;flex-wrap:wrap;gap:5px 4px;padding-right:70px;box-sizing:border-box;justify-content:flex-start!important;align-items:center!important;}' +
          '#cfg-m3d-hud>div:nth-child(2),#cfg-m3d-hud>div:nth-child(4){height:30px;box-sizing:border-box;}' +
          '#cfg-m3d-minelvl{height:30px;box-sizing:border-box;gap:4px!important;font-size:0!important;padding:3px 8px!important;}#cfg-m3d-minelvl::before{content:"\\1F31F  Lv";font-size:11px;}#cfg-m3d-minelvl>span{font-size:11px!important;}#cfg-m3d-xp{display:none!important;}#cfg-m3d-minelvl>span:nth-of-type(2){width:30px!important;}' +
          '#cfg-m3d-hud>div{gap:4px!important;}' +
          '#cfg-m3d-hud>div>div{padding:3px 8px!important;font-size:11px!important;}' +
          '#cfg-m3d-settings,#cfg-m3d-shop{width:32px!important;height:32px!important;font-size:15px!important;}' +
          '#cfg-m3d-corner{top:max(6px,env(safe-area-inset-top))!important;right:max(6px,env(safe-area-inset-right))!important;gap:5px!important;}#cfg-m3d-exit,#cfg-m3d-bug{width:30px!important;height:30px!important;font-size:13px!important;}#cfg-m3d-bug{font-size:14px!important;}' +
          '#cfg-m3d-pills{order:10;flex:0 0 calc(100% + 70px)!important;margin-right:-70px;flex-wrap:nowrap!important;justify-content:flex-start!important;overflow-x:auto;scrollbar-width:none;padding:0 0 2px!important;gap:5px!important;-webkit-overflow-scrolling:touch;}#cfg-m3d-pills::-webkit-scrollbar{display:none;}' +
          '#cfg-m3d-pills>div{flex:0 0 auto;padding:4px 9px!important;font-size:12px!important;white-space:nowrap;}' +
          '#cfg-m3d-rate,#cfg-m3d-drone-badge{font-size:10px!important;}' +
          '#cfg-m3d-joy{width:96px!important;height:96px!important;left:10px!important;bottom:12px!important;}' +
          '#cfg-m3d-dig{width:64px!important;height:64px!important;font-size:24px!important;}' +
          '#cfg-m3d-action,#cfg-m3d-bag,#cfg-m3d-rope{width:44px!important;height:44px!important;font-size:18px!important;}' +
          '#cfg-m3d-rbtns{gap:7px!important;right:10px!important;bottom:12px!important;}' +
          '#cfg-m3d-toast{top:44px!important;font-size:11px!important;max-width:92%!important;}' +
          '#cfg-m3d-minimap{width:72px!important;height:72px!important;top:48px!important;left:8px!important;}' +
          '#cfg-m3d-panel{max-height:82%!important;padding:10px 12px 16px!important;}' +
        '}' +
        /* Ryan 2026-10-20: on a landscape phone the bottom sheet covered the whole screen — show it as a side sheet on the right instead */
        '@media (max-height:520px) and (orientation:landscape){#cfg-m3d-panel{left:auto!important;right:0!important;transform:none!important;top:0!important;bottom:0!important;width:min(440px,56%)!important;max-height:none!important;height:100%!important;border-top:0!important;border-left:2px solid #c8a84b!important;border-radius:12px 0 0 12px!important;overflow-x:hidden!important;padding:8px 10px calc(10px + env(safe-area-inset-bottom,0px)) 12px!important;padding-right:max(10px,env(safe-area-inset-right,0px))!important;}}' +
        '@media (max-width:420px){#cfg-m3d-hud>div:nth-child(2){display:none!important;}#cfg-m3d-hud>div:nth-child(4){padding:3px 6px!important;font-size:12px!important;gap:3px!important;}#cfg-m3d-settings,#cfg-m3d-shop{width:30px!important;height:30px!important;font-size:14px!important;}#cfg-m3d-minelvl>span:nth-of-type(2){display:none!important;}}' +
      '</style>' +
      '<canvas id="cfg-m3d-canvas" style="position:absolute;inset:0;width:100%;height:100%;display:block;"></canvas>' +
      '<div id="cfg-m3d-hud" style="position:absolute;top:10px;left:10px;right:10px;display:flex;justify-content:space-between;align-items:flex-start;pointer-events:none;font-family:system-ui,sans-serif;">' +
        '<div style="display:flex;gap:8px;pointer-events:auto;">' +
          '<button id="cfg-m3d-settings" style="width:40px;height:40px;border-radius:10px;background:rgba(55,40,26,0.92);border:1px solid rgba(255,220,150,.35);color:#f0dcae;font-size:18px;cursor:pointer;">&#x2699;&#xFE0F;</button>' +
          '<button id="cfg-m3d-shop" style="width:40px;height:40px;border-radius:10px;background:rgba(55,40,26,0.92);border:1px solid rgba(255,220,150,.35);color:#f0dcae;font-size:18px;cursor:pointer;">&#x1F6D2;</button>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:6px;background:rgba(10,10,14,0.82);border:1px solid rgba(255,220,150,.35);padding:6px 14px;border-radius:8px;color:#fff;font-weight:800;font-size:14px;text-shadow:0 1px 2px #000;">' +
          '<span style="color:#ffd86b;">&#x1F392;</span><span id="cfg-m3d-obj">0/15</span>' +
        '</div>' +
        '<div id="cfg-m3d-minelvl" title="Mine level — earned by digging, smelting, cutting gems and making jewelry here. Higher levels pay more for every sale." style="display:flex;align-items:center;gap:7px;background:rgba(10,10,14,0.82);border:1px solid rgba(255,216,107,.4);padding:5px 12px;border-radius:8px;color:#ffd86b;font-weight:800;font-size:13px;pointer-events:auto;">'
          + '&#x1F31F; Mine Lv <span id="cfg-m3d-lvl">1</span><span style="display:inline-block;width:64px;height:6px;background:rgba(255,255,255,.12);border-radius:3px;overflow:hidden;"><span id="cfg-m3d-lvlbar" style="display:block;height:100%;width:0%;background:linear-gradient(90deg,#c9a24a,#ffd86b);"></span></span>'
          + '<span id="cfg-m3d-xp" style="color:#cbbd9c;font-weight:600;font-size:11px;">0 XP</span><span id="cfg-m3d-lvlx" style="color:#7cff9b;font-size:11px;">×1.00</span></div>' +
        '<div style="display:flex;align-items:center;gap:6px;background:rgba(10,10,14,0.82);border:1px solid rgba(255,220,150,.35);padding:6px 14px;border-radius:8px;color:#fff;font-weight:800;font-size:14px;text-shadow:0 1px 2px #000;">' +
          '<span style="color:#8fd6ff;">&#x1F4CF;</span><span id="cfg-m3d-depth">0.0m / '+ROCK_UNLOCK_DEPTH+'m</span>' +
        '</div>' +
        '<div id="cfg-m3d-pills" style="display:flex;gap:8px;pointer-events:auto;">' +
          '<div id="cfg-m3d-ratepill" title="What this camp is earning right now, after wages. While you are away it keeps earning at this rate for up to 24 h. Tap to switch per second / per minute" style="display:flex;align-items:center;gap:5px;background:rgba(10,10,14,0.85);border:1px solid rgba(120,230,170,.28);padding:5px 12px;border-radius:20px;color:#9effc2;font-weight:800;font-size:13px;cursor:pointer;">&#x1F4C8;<span id="cfg-m3d-rate">+0.00/min</span></div>' +
          '<div id="cfg-m3d-goldpill" title="Tap for your gold ledger" style="cursor:pointer;pointer-events:auto;position:relative;display:flex;align-items:center;gap:5px;background:rgba(10,10,14,0.85);border:1px solid rgba(255,200,80,.3);padding:5px 12px;border-radius:20px;color:#ffcf4a;font-weight:800;font-size:13px;">&#x1F4B0;<span id="cfg-m3d-gold">0</span></div>' +
          '<div id="cfg-m3d-tmpill" style="position:relative;display:flex;align-items:center;gap:6px;background:rgba(10,10,14,0.85);border:1px solid rgba(255,220,150,.3);padding:5px 6px 5px 12px;border-radius:20px;color:#ffd86b;font-weight:800;font-size:13px;"><span id="cfg-m3d-energy" title="Tap for your Energy ledger" style="cursor:pointer">0</span>&#x26A1;<span id="cfg-m3d-usd" title="Value when withdrawals open at a $100k market cap" style="color:#8fe3a3;font-size:10.5px;font-weight:700"></span><button id="cfg-m3d-buy" style="width:22px;height:22px;border-radius:50%;background:#2f9e5a;color:#fff;border:0;font-weight:900;cursor:pointer;line-height:1;">+</button></div>' +
          '<div style="display:flex;align-items:center;gap:5px;background:rgba(10,10,14,0.85);border:1px solid rgba(255,220,150,.3);padding:5px 12px;border-radius:20px;color:#e8c65a;font-weight:800;font-size:13px;">&#x1F9F1;<span id="cfg-m3d-bars">0</span></div>' +
          '<div id="cfg-m3d-drone-badge" style="display:none;align-items:center;gap:5px;background:rgba(10,10,14,0.85);border:1px solid rgba(0,180,255,.35);padding:5px 12px;border-radius:20px;color:#00b4ff;font-weight:800;font-size:12px;cursor:pointer;" onclick="window.CFGMine3D&&window.CFGMine3D._openHelipad&&window.CFGMine3D._openHelipad()">&#x1F916; Fleet</div>' +
        '</div>' +
      '</div>' +
      /* Ryan 2026-10-14: ✕ and 🐞 live in their own corner box (not inside the scrolling pill row, which hid the ✕ on iPhones) */
      '<div id="cfg-m3d-corner"><button id="cfg-m3d-bug" title="Report a bug (get rewarded if we fix it)" aria-label="Report a bug">&#x1F41E;</button><button id="cfg-m3d-exit" title="Back to the map" aria-label="Exit">&#x2715;</button></div>' +
      '<div id="cfg-m3d-toast" style="position:absolute;top:50px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.7);color:#ffd86b;padding:6px 14px;border-radius:18px;font-size:13px;pointer-events:none;opacity:0;transition:opacity .3s;text-align:center;max-width:80%;"></div>' +
      '<div id="cfg-m3d-timers" style="display:none;position:absolute;inset:0;pointer-events:none;"></div>' +
      '<div id="cfg-m3d-joy" style="position:absolute;left:18px;bottom:24px;width:120px;height:120px;"></div>' +
      '<div style="position:absolute;left:50%;bottom:18px;transform:translateX(-50%);display:flex;align-items:center;gap:8px;pointer-events:none;">' +
        '<div style="width:32px;height:32px;background:#e0b64a;border:2px solid #8a5a00;transform:rotate(45deg);display:flex;align-items:center;justify-content:center;border-radius:6px;"><span style="transform:rotate(-45deg);color:#3a2600;font-size:15px;">&#x26A1;</span></div>' +
        '<div style="width:190px;height:16px;background:#2a1e12;border:2px solid #6b4a22;border-radius:9px;overflow:hidden;box-shadow:inset 0 0 5px rgba(0,0,0,.6);"><div id="cfg-m3d-stambar" style="height:100%;width:100%;background:linear-gradient(90deg,#17a86a,#5ce0a0);"></div></div>' +
      '</div>' +
      '<div id="cfg-m3d-rbtns" style="position:absolute;right:16px;bottom:22px;display:flex;flex-direction:column;gap:12px;align-items:center;pointer-events:auto;">' +
        '<button id="cfg-m3d-action" style="display:none;width:58px;height:58px;border-radius:50%;background:radial-gradient(circle at 40% 33%,#caa15e,#6b4a22);color:#2a1a00;border:3px solid #e8c98a;font-weight:800;font-size:22px;cursor:pointer;"></button>' +
        '<button id="cfg-m3d-bag" style="width:58px;height:58px;border-radius:50%;background:radial-gradient(circle at 40% 33%,#b98d4f,#5a3a18);color:#2a1a00;border:3px solid #e8c98a;font-size:22px;cursor:pointer;">&#x1F392;</button>' +
        '<button id="cfg-m3d-rope" style="width:58px;height:58px;border-radius:50%;background:radial-gradient(circle at 40% 33%,#caa15e,#6b4a22);color:#2a1a00;border:3px solid #e8c98a;font-size:24px;cursor:pointer;">&#x1FAA2;</button>' +
        '<button id="cfg-m3d-dig" style="width:84px;height:84px;border-radius:50%;background:radial-gradient(circle at 40% 33%,#e6bd52,#8a5a00);color:#2a1a00;border:3px solid #ffd86b;font-size:32px;cursor:pointer;">&#x26CF;&#xFE0F;</button>' +
      '</div>' +
      // Mine map overlay (shown when in rock mine)
      '<canvas id="cfg-m3d-minimap" width="96" height="96" style="display:none;position:absolute;left:16px;top:60px;width:96px;height:96px;border-radius:6px;border:1px solid rgba(255,200,100,.35);opacity:0.85;image-rendering:pixelated;"></canvas>' +
      // slide-up building panel
      '<div id="cfg-m3d-panel" style="display:none;position:absolute;left:50%;transform:translateX(-50%);width:min(620px,100%);box-sizing:border-box;z-index:40;bottom:0;max-height:78%;text-align:left;overflow:auto;background:linear-gradient(180deg,#161320,#0d0b14);border-top:2px solid #c8a84b;border-radius:16px 16px 0 0;padding:14px 16px 22px;color:#eee;box-shadow:0 -8px 30px rgba(0,0,0,.5);">' +
        '<div style="display:flex;align-items:center;margin:-14px -16px 10px;padding:12px 16px 8px;position:sticky;top:-14px;z-index:2;background:#161320;border-bottom:1px solid rgba(200,168,75,.25);"><b id="cfg-m3d-panel-title" style="font-size:16px;color:#ffd86b;flex:1;"></b><button id="cfg-m3d-panel-x" style="background:#333;color:#fff;border:0;border-radius:16px;padding:5px 12px;cursor:pointer;">Close</button></div>' +
        '<div id="cfg-m3d-panel-body"></div>' +
      '</div>' +
      // tutorial
      '<div id="cfg-m3d-tut" style="display:none;position:absolute;inset:0;background:rgba(0,0,0,0.72);color:#fff;z-index:5;padding:24px;box-sizing:border-box;align-items:center;justify-content:center;text-align:center;flex-direction:column;">'+
        '<div id="cfg-m3d-tut-body" style="max-width:440px;font-size:16px;line-height:1.55;white-space:pre-line;"></div>'+
        '<button id="cfg-m3d-tut-next" style="margin-top:18px;background:#ffd86b;color:#1a1200;border:0;padding:10px 22px;border-radius:20px;font-weight:800;cursor:pointer;">Got it →</button>'+
      '</div>';
    document.body.appendChild(o);
    S.overlay = o; S.canvas = o.querySelector('#cfg-m3d-canvas');

    var q=function(id){return o.querySelector(id);};
    S.el = { energy:q('#cfg-m3d-energy'), rate:q('#cfg-m3d-rate'), gold:q('#cfg-m3d-gold'), tmPill:q('#cfg-m3d-tmpill'), goldPill:q('#cfg-m3d-goldpill'), bars:q('#cfg-m3d-bars'), obj:q('#cfg-m3d-obj'), depth:q('#cfg-m3d-depth'), stambar:q('#cfg-m3d-stambar'),
             toast:q('#cfg-m3d-toast'), timers:q('#cfg-m3d-timers'), action:q('#cfg-m3d-action'),
             panel:q('#cfg-m3d-panel'), panelTitle:q('#cfg-m3d-panel-title'), panelBody:q('#cfg-m3d-panel-body'),
             minimap:q('#cfg-m3d-minimap'), droneFleetBadge:q('#cfg-m3d-drone-badge') };
    S.hud = {
      refresh:function(){
        try{ var _lv=S.level||1, _x=S.xp||0, _a=50*Math.pow(_lv-1,2), _b=50*Math.pow(_lv,2);
          var _e1=document.getElementById('cfg-m3d-lvl'); if(_e1) _e1.textContent=_lv;
          var _e2=document.getElementById('cfg-m3d-lvlbar'); if(_e2) _e2.style.width=Math.max(0,Math.min(100,(_x-_a)/Math.max(1,_b-_a)*100))+'%';
          var _e3=document.getElementById('cfg-m3d-xp'); if(_e3) _e3.textContent=Math.floor(_x).toLocaleString()+' / '+_b.toLocaleString()+' XP';
          var _e4=document.getElementById('cfg-m3d-lvlx'); if(_e4) _e4.textContent='×'+levelMult().toFixed(2)+' pay'; }catch(e){}
        _liveBalances(0, true);
        if(S.el.bars) S.el.bars.textContent=S.barsCount;
        if(S.el.obj) S.el.obj.textContent=S.invCount+'/'+S.backpackCap;
        if(S.el.depth) S.el.depth.textContent=S.mineType==='gem'?('💎 '+(S.gemReserve||0)+' gems left'):(S.deepest||0).toFixed(1)+'m / '+(S.unlockedRock?'OPEN':(ROCK_UNLOCK_DEPTH+'m'));
        if(S.el.stambar) S.el.stambar.style.width=Math.max(0,Math.min(100,(S.stamina/(S.staminaMax||100))*100))+'%';
        renderJobClocks();
      },
      depth:function(d){ /* depth shown via toast on dig */ },
      msg:function(t){ S.el.toast.textContent=t; S.el.toast.style.opacity='1'; clearTimeout(S.el.toast._t); S.el.toast._t=setTimeout(function(){if(S&&S.el)S.el.toast.style.opacity='0';},2800); }
    };
    o.querySelector('#cfg-m3d-exit').onclick = exit;
    o.querySelector('#cfg-m3d-bug').onclick = function(e){ e.stopPropagation(); if(window.TMBugs) window.TMBugs.open(); else if(S.hud&&S.hud.msg) S.hud.msg('Bug reports are loading — try again in a moment'); };
    o.querySelector('#cfg-m3d-dig').onclick = function(){ digNearest(); };
    o.querySelector('#cfg-m3d-panel-x').onclick = closePanel;
    o.querySelector('#cfg-m3d-settings').onclick = function(){ openBuilding('settings'); };
    o.querySelector('#cfg-m3d-shop').onclick = function(){ openBuilding('store'); };
    o.querySelector('#cfg-m3d-buy').onclick = buyEnergy;
    o.querySelector('#cfg-m3d-ratepill').onclick = function(){ S._ratePerSec=!S._ratePerSec; try{ localStorage.setItem('tmRateUnit', S._ratePerSec?'s':'min'); }catch(e){} _liveBalances(0,true); };
    o.querySelector('#cfg-m3d-rope').onclick = climbUp;
    o.querySelector('#cfg-m3d-bag').onclick = function(){ openBuilding('inventory'); };
    S.el.action.onclick = function(){ if(S.nearBuilding) openBuilding(S.nearBuilding); };

    // Landscape mode is scoped to the 3D mine only: the 2D map stays portrait-
    // friendly. On mobile we go fullscreen on the mine overlay, then lock
    // landscape; both are released in exit().
    document.body.classList.add('cfg-mine3d-open');
    if (isMobile()){
      requestFullscreenBestEffort(S.overlay || document.documentElement);
      lockLandscapeBestEffort();
      if (window.matchMedia && window.matchMedia('(orientation: portrait)').matches){
        S.hud.msg('↻ Rotate to landscape for the best view');
      }
      var retryMobileFullscreen = function(){
        if(!S) return;
        requestFullscreenBestEffort(S.overlay || document.documentElement);
        lockLandscapeBestEffort();
      };
      window.addEventListener('pointerup', retryMobileFullscreen, { once: true });
      window.addEventListener('touchend', retryMobileFullscreen, { once: true });
    }
    window.addEventListener('resize', onResize);
  }

  // The game's live player record (kept fresh by periodic syncs); falls back to the one the mine opened with.
  function _livePlayer(){ try{ var lp=global.cfgGame&&global.cfgGame.getPlayer&&global.cfgGame.getPlayer(); if(lp && S.plot && S.plot.player && lp.userId===S.plot.player.userId) return lp; }catch(e){} return S&&S.plot&&S.plot.player; }
  /* 💲 Economy price index (Ryan 2026-10-14). Energy prices follow how much Energy a full-time player can actually draw
     per day (the regulator's daily cap, smoothed: at most ±2% per 30 min). When the coin rises the cap in Energy falls, so
     things cost less Energy but more dollars — and earn more dollars — keeping the payback the same in DAYS of play. A
     one-day pump or dump only nudges prices; a lasting move carries through. The index is 1 at today's tuning. */
  function priceIndex(){ try{ var e=global.cfgGame&&global.cfgGame.getState&&global.cfgGame.getState().economy; var m=e&&Number(e.priceIndex); return m>0?Math.max(0.02,Math.min(50,m)):1; }catch(_){ return 1; } }
  function EP(n){ var v=(Number(n)||0)*priceIndex(); return v>=100?Math.round(v):Math.max(1,Math.round(v*100)/100); }
  /* Ryan 2026-10-14: running costs never exceed what the work produced — costs come out of the haul (capped at a share of it). */
  var COST_SHARE_MAX=0.25;
  function oreValueOf(id,n){ var c=CATALOG[id]; return (c&&Number(c.value)||0)*(n||1); }
  function gemCutAvg(){ var t=0,n=0; GEM_MINE_RAW_IDS.forEach(function(id){ var c=CATALOG['cut_'+id]; if(c){ t+=c.value; n++; } }); return n?t/n:600; }
  function usd(e){ try{ if(global.TMUsd) return ' (≈'+global.TMUsd.fmt(e)+')'; var ec=global.cfgGame&&global.cfgGame.getState&&global.cfgGame.getState().economy, p=ec&&Number(ec.priceUsd); if(!(p>0)) return ''; var v=e*p; return ' (≈$'+(v>=100?Math.round(v).toLocaleString():v>=1?v.toFixed(2):v.toPrecision(2))+')'; }catch(_){ return ''; } }
  function playerGold(){ var p=_livePlayer(); return p&&isFinite(p.gold)?Number(p.gold):0; }
  /* ── Live balances ─────────────────────────────────────────────────────────
     • Displayed numbers glide toward the true balance every frame (no jumps).
     • Every change pops a +/− tag beside the balance, so a spend that lands while
       earnings arrive still reads clearly (−120 and +8 shown separately).
     • The earnings rate is measured from what actually came in over the last few
       minutes (falls back to the estimate), shown per second or per minute. */
  var _earnLog=[];   // [timeMs, amount] of passive income (workers, drill, rover, idle)
  function _noteEarning(v, src){
    if(!v) return; _earnLog.push([Date.now(),v]); if(_earnLog.length>400) _earnLog.shift();
    // idle profile: what this camp actually earns per minute, by source, net of drill wages —
    // the server keeps paying this rate while you're away (up to 24 h)
    if(S){ var A=S._idleAcc||(S._idleAcc={start:Date.now(),base:0,drill:0}); if(src==='drill'||src==='drillWage') A.drill+=v; else A.base+=v; }
  }
  function _idleProfileNow(){
    var A=S&&S._idleAcc; if(!A) return S&&S.idleProfile||null;
    var mins=(Date.now()-A.start)/60000;
    if(mins<3) return S.idleProfile||null;
    return { base:Math.round(Math.max(0,A.base/mins)*1000)/1000, drill:Math.round(Math.max(0,A.drill/mins)*1000)/1000, mins:Math.round(mins*10)/10, at:Date.now() };
  }
  function _measuredRatePerMin(){
    var now=Date.now(), win=5*60*1000, since=Math.max(S._campStart||now, now-win), sum=0;
    for(var i=_earnLog.length-1;i>=0;i--){ if(_earnLog[i][0]<since) break; sum+=_earnLog[i][1]; }
    var mins=(now-since)/60000; return mins>=1.5 ? sum/mins : null;
  }
  function _fmtBal(v){ v=Number(v)||0; var a=Math.abs(v); if(a>=1e6) return (v/1e6).toFixed(2)+'M'; if(a>=1e4) return Math.round(v).toLocaleString(); return v.toFixed(2); }
  function _flashDelta(pill, d, isGold){
    if(!pill || !isFinite(d) || Math.abs(d)<0.005) return;
    var t=document.createElement('div'), up=d>0;
    t.textContent=(up?'+':'−')+(Math.abs(d)>=100?Math.round(Math.abs(d)).toLocaleString():Math.abs(d).toFixed(2))+(isGold?' 💰':' ⚡');
    t.style.cssText='position:absolute;right:6px;top:100%;margin-top:2px;font:800 12px system-ui;color:'+(up?'#7dffa8':'#ff8a80')+';text-shadow:0 1px 3px #000;pointer-events:none;white-space:nowrap;transition:transform 1.4s ease-out,opacity 1.4s ease-in;opacity:1;';
    pill.appendChild(t); requestAnimationFrame(function(){ t.style.transform='translateY('+(up?'-26px':'18px')+')'; t.style.opacity='0'; });
    setTimeout(function(){ t.remove(); }, 1500);
  }
  function _liveBalances(dt, force){
    if(!S||!S.el) return;
    var tm=playerEnergy(), gd=playerGold();
    if(S._shownTm==null || force&&S._lastTm==null){ S._shownTm=tm; S._shownGold=gd; S._lastTm=tm; S._lastGold=gd; }
    if(Math.abs(tm-S._lastTm)>=0.005){ _flashDelta(S.el.tmPill, tm-S._lastTm, false); S._lastTm=tm; }
    if(Math.abs(gd-S._lastGold)>=0.005){ _flashDelta(S.el.goldPill, gd-S._lastGold, true); S._lastGold=gd; }
    var k=dt>0?Math.min(1,dt*6):1;
    S._shownTm+=(tm-S._shownTm)*k; S._shownGold+=(gd-S._shownGold)*k;
    if(Math.abs(tm-S._shownTm)<0.005) S._shownTm=tm; if(Math.abs(gd-S._shownGold)<0.5) S._shownGold=gd;
    if(S.el.energy) S.el.energy.textContent=_fmtBal(S._shownTm);
    if(global.TMUsd){ var ue=S.el.usd||(S.el.usd=S.overlay&&S.overlay.querySelector('#cfg-m3d-usd')); if(ue){ var ut='≈'+global.TMUsd.fmt(S._shownTm); if(ue.textContent!==ut) ue.textContent=ut; } }
    if(S.el.gold) S.el.gold.textContent=Math.round(S._shownGold).toLocaleString();
    if(S.el.rate && (force || Math.floor(Date.now()/500)!==S._rateTick)){ S._rateTick=Math.floor(Date.now()/500);
      var meas=_measuredRatePerMin(), _ip=S.idleProfile, rpm=Math.max(0, meas!=null?meas:Math.max(mineRatePerMin(), _ip?((Number(_ip.base)||0)+(Number(_ip.drill)||0)):0));   // until measured: the rate this camp earned last time
      S.el.rate.textContent=(S._ratePerSec ? '+'+(rpm/60).toFixed(3)+'/s' : '+'+rpm.toFixed(2)+'/min')+(meas==null?' est.':''); }
  }
  // Credit passive income straight away (was held until the next visit) — whole coins to the balance, fractions carried.
  function _creditLive(v, source){
    if(!(v>0)) return;
    S.idleCarry=(S.idleCarry||0)+v; _noteEarning(v, source);
    var g=Math.floor(S.idleCarry);
    if(g>0){ S.idleCarry-=g; _localEnergy+=g; _tmBk(({worker:'Worker deposits',drill:'Drill deposits',rover:'Rover deposits'})[source]||String(source||'Camp income'), g); S.earnedTotal=(S.earnedTotal||0)+g; creditServer(g, source||'worker'); }
    S.hud.refresh();
  }
  function playerEnergy(){
    var lp=_livePlayer();
    if (lp && typeof lp.arayaEnergyBalance === 'number') return lp.arayaEnergyBalance + _localEnergy;
    if (S.plot && S.plot.player && typeof S.plot.player.arayaEnergyBalance === 'number') return S.plot.player.arayaEnergyBalance + _localEnergy;
    if (S.plot && S.plot.player && typeof S.plot.player.okkBalance === 'number') return S.plot.player.okkBalance + _localEnergy;
    return _localEnergy;
  }
  /* ── Crew maths: the same numbers and limits the server pays idle income by (game-api camp.js) ──
     Crew training (tier 1–5): miners ×1.00 / ×1.25 / ×1.50 / ×1.75 / ×2.00 — +25% of the BASE rate per
       training, added (not compounded). Miners only.
     Miner skill (1–10): +15% of the base per level → ×2.35 at level 10. Multiplies with crew training.
     Jeweler skill (1–10): +20% per level → ×2.8 at 10: their Energy rate AND how fast they craft.
     Base rates: miner 0.15 Energy/min, jeweler 0.05 Energy/min. Wages: 0.05 Energy/min per worker (any job or none).
     Up to 40 workers per camp; up to 10 jewelers count toward income (3 can work the benches at once). */
  var CREW={ MAX_TIER:5, MAX_SKILL:10, MAX_WORKERS:40, MAX_JEWELERS_PAID:3, BENCHES:3,
    MINER_BASE:0.15, JEWELER_BASE:0.05, WAGE:0.05, TIER_STEP:0.25, MINER_STEP:0.15, JEWELER_STEP:0.2,
    TIER_COST:3000, MINER_COST:1500, JEWELER_COST:2200, HIRE_COST:250 };   // skill/tier steps scale ^1.5 below — a +15–25% boost to the whole crew pays back over ~2–3 months
  function crewTier(){ return Math.max(1,Math.min(CREW.MAX_TIER,(S&&S.workerTier)||1)); }
  function crewMult(t){ return 1+CREW.TIER_STEP*((t||crewTier())-1); }
  function skillLv(job){ return Math.max(1,Math.min(CREW.MAX_SKILL,(S&&S.workerSkill&&S.workerSkill[job])||1)); }
  function minerSkillMult(l){ return 1+CREW.MINER_STEP*((l||skillLv('mine'))-1); }
  function jewelerSkillMult(l){ return 1+CREW.JEWELER_STEP*((l||skillLv('jeweler'))-1); }
  /* Worker jewelry (server supply.js): pieces given to this camp's workers boost their output for 30 days. */
  function jewelMult(){ return Math.max(0.8, Math.min(1.6, Number(S&&S.crew&&S.crew.mult)||1)); }
  /* ✨ enchanted jewelry on the crew (supply.js crewEffects): walk speed, rest, carry, wages, energy — crew-wide averages */
  function jfx(k){ var e=S&&S.crew&&S.crew.effects; return e&&isFinite(e[k])?Number(e[k]):0; }
  function perMinerPerMin(){ return CREW.MINER_BASE*crewMult()*minerSkillMult()*jewelMult(); }
  function perJewelerPerMin(){ return CREW.JEWELER_BASE*jewelerSkillMult()*jewelMult(); }
  function _loadCrew(){
    try{ var api=global.cfgGame&&global.cfgGame._api, pl=S&&S.plot&&S.plot.player; if(!api||!pl||!pl.userId||!S.profile) return Promise.resolve(null);
      return api.get('/plot/'+encodeURIComponent(S.profile.plotId||S.plot.plotId)+'/crew?userId='+encodeURIComponent(pl.userId)+'&workers='+(S.workers||0)).then(function(d){ if(S&&d&&d.ok){ S.crew=d; S.hud&&S.hud.refresh&&S.hud.refresh(); } return d; }).catch(function(){ return null; });
    }catch(e){ return Promise.resolve(null); }
  }
  function _giveJewel(assetId, fromCamp, opt){
    var api=global.cfgGame&&global.cfgGame._api, pl=S.plot&&S.plot.player; if(!api||!pl) return;
    var plotId=S.profile.plotId||S.plot.plotId;
    var ship=fromCamp ? api.post('/vault/deposit',{userId:pl.userId,plotId:plotId,region:S.profile.region,mineralScore:S.profile.mineralScore,items:[{mineralId:assetId,count:1}]}).then(function(r){ if(!r||!r.shipped||!r.shipped[assetId]) throw new Error('Could not move it from the bank'); S.vault[assetId]=Math.max(0,(S.vault[assetId]||0)-1); if(!S.vault[assetId]) delete S.vault[assetId]; persist(); }) : Promise.resolve();
    ship.then(function(){ return api.post('/plot/crew/equip',Object.assign({userId:pl.userId,plotId:plotId,workers:S.workers||0}, opt && opt.src!=='vault' ? (opt.src==='jewelry'?{src:'jewelry',jewelryId:opt.id}:{src:'showroom',showroomId:opt.id}) : {src:'vault',assetId:assetId})); })
      .then(function(r){ if(!r||!r.ok) throw new Error(r&&r.error||'Could not equip'); S.hud.msg(r.message); return _loadCrew(); }).then(function(){ openBuilding('train'); })
      .catch(function(e){ S.hud.msg('❌ '+((e&&e.message)||'Could not equip')); openBuilding('train'); });
  }
  function mineGrossRatePerMin(){
    if(!S) return 0;
    var condF=_mineHealth()/100;
    var mineWorkers=Math.min(CREW.MAX_WORKERS, S.workerJobs&&S.workerJobs.mine!=null ? (S.workerJobs.mine||0) : (S.workers||0));
    var jewelerWorkers=Math.min(CREW.MAX_JEWELERS_PAID, S.workerJobs&&S.workerJobs.jeweler!=null ? (S.workerJobs.jeweler||0) : 0);
    var sluiceRate=(S.sluice && S.fuel>0) ? 0.8 : 0;
    // (Ryan 2026-10-16) miners and jewelers work by hand — worn MACHINES (sluice, oil rig) earn less, but machine condition
    // no longer cuts the whole crew's pay to zero. Miners whose ground is worked out crew the drills (a steady 60% floor).
    var taper=reserveTaper(), minerF=_allMinesDepleted() && S.drill>0 ? Math.max(0.6, taper) : taper;
    var crewRate=mineWorkers*perMinerPerMin()*minerF + jewelerWorkers*perJewelerPerMin();
    var machineRate=(sluiceRate*taper + Math.min(3,S.oilRig||0) * 0.25) * condF;
    return crewRate + machineRate;
  }
  // The Energy market-cap regulator's reward multiplier (×0.1–×1.5) scales every camp payout.
  function marketMult(){ return (S && S._mm) ? S._mm : 1; }
  function _loadEconomy(){
    try{ var api=global.cfgGame&&global.cfgGame._api; if(!api||!S) return;
      api.get('/economy/public').then(function(d){ if(d && d.rewardMult>0){ lsSet('tmEconomy',{rewardMult:Number(d.rewardMult),at:Date.now()}); if(S){ S._mm=Number(d.rewardMult); S._econ=d; } } }).catch(function(){}); }catch(e){}
  }
  function mineRatePerMin(){
    return Math.max(0, mineGrossRatePerMin() - (S&&S.workers||0) * CREW.WAGE) * marketMult();
  }
  /** What the camp is ACTUALLY banking right now (workers' and drills' deposits over the last few minutes), or null. */
  function liveCampRatePerMin(){ try{ return _measuredRatePerMin(); }catch(_){ return null; } }

  /* ── Developer / admin quick-access check ── */
  function isDevUser(){
    var p=S&&S.plot&&S.plot.player;
    if(p && p.isAdmin===true) return true;
    // the mine keeps the player object it was opened with; sign-in paths can replace it, so also read the live one
    try{ var lp=global.cfgGame&&global.cfgGame.getPlayer&&global.cfgGame.getPlayer(); if(lp && lp.isAdmin===true) return true; }catch(e){}
    return !!(S && S._adminOk);
  }
  // Ask the server once per camp visit (JWT-verified) — admins can always enter every mine for testing.
  function _confirmAdmin(){
    if(!S || S._adminAsked || isDevUser()) { _refreshPortals(); return; }
    S._adminAsked=true;
    try{ var api=global.cfgGame&&global.cfgGame._api; if(!api) return;
      api.get('/admin/whoami').then(function(d){ if(S && d && d.admin===true){ S._adminOk=true; _refreshPortals(); S.hud.msg('🔧 Admin access: all mines are open for testing'); } }).catch(function(){}); }catch(e){}
  }
  /* Mine entrances: boarded up (and solid) until the player qualifies. */
  function rockOpen(){ return isDevUser() || !!(S && S.unlockedRock); }
  function gemOpen(){ return isMemberInMine(); }
  function _refreshPortals(){
    if(!S||!S.scene) return;
    var ro=rockOpen(), go=gemOpen(), b=S.buildings||{};
    if(S.portalPlanks) S.portalPlanks.visible=!ro;
    if(S.gemPlanks) S.gemPlanks.visible=!go;
    function relabel(key,txt,g){ if(!g) return; if(S[key]){ S.scene.remove(S[key]); } var l=label(txt); l.position.set(g.position.x,g===b.portal?3.6:4.2,g.position.z); S.scene.add(l); S[key]=l; }
    relabel('_portalLabel', ro?(isDevUser()&&!S.unlockedRock?'⛰️ ROCK MINE (admin)':'⛰️ ROCK MINE'):'🪵 ROCK MINE — boarded up', b.portal);
    relabel('_gemLabel', go?'💎 CRYSTAL CAVERN':'🪵 CRYSTAL CAVERN — members only', b.gemportal);
  }

  /* ── Gem Mine: membership check ── */
  function isMemberInMine(){
    var p=S&&S.plot&&S.plot.player;
    if(!p) return false;
    // Creator always has access
    if(p.isAdmin===true) return true;
    if(isDevUser()) return true;
    var m=p.membership||(global.cfgGame&&global.cfgGame._membership&&global.cfgGame._membership())||{};
    if(m.type==='lifetime'||m.type==='okk') return true;
    // expiresAt may be an ISO string or a ms timestamp — normalise before comparing
    // (the old string>number comparison always failed, locking paying members out).
    var exp = m.expiresAt ? (typeof m.expiresAt==='number' ? m.expiresAt : new Date(m.expiresAt).getTime()) : 0;
    if(m.active && !m.expiresAt && m.type) return true;
    return !!(exp && exp > Date.now());
  }

  /* ── Gem Mine: bot/worker helpers ── */
  function _activeBotCount(){
    if(!S) return 0;
    var maxCovered=(S.gemWorkers||0)*GEM_MINE_BOTS_PER_WORKER;
    return Math.min(S.gemBots||0, maxCovered);
  }
  function _gemBotCutRatePerHour(){
    return _activeBotCount() * GEM_MINE_BOT_CUTS_PER_HOUR;
  }

  /* ── Gem Mine: buy warehouse ── */
  function buyGemWarehouse(){
    if(!isMemberInMine()){S.hud.msg('💎 Gem Mine requires a membership or ARAYA Energy (⚡) holdings.');return;}
    if(S.gemWarehouse){S.hud.msg('Warehouse already built!');return;}
    var cost=EP(GEM_MINE_WAREHOUSE_COST);
    if(playerEnergy()<cost){S.hud.msg('Need ⚡'+cost.toLocaleString()+' ARAYA Energy (⚡) (have ⚡'+Math.floor(playerEnergy()).toLocaleString()+')');return;}
    _localEnergy-=cost; _tmBk('Gem warehouse', -cost);
    S.gemWarehouse=true;
    persist();
    S.hud.msg('🏭 Gem Warehouse built! Now buy Gem Bots to fill it.');
    openBuilding('gemwarehouse');
  }

  /* ── Gem Mine: buy gem bots ── */
  function buyGemBot(){
    if(!S.gemWarehouse){S.hud.msg('Build the Gem Warehouse first.');return;}
    if((S.gemBots||0)>= GEM_MINE_MAX_BOTS){S.hud.msg('Warehouse full — 100 gem bots max.');return;}
    var cost=EP(GEM_MINE_BOT_COST);
    if(playerEnergy()<cost){S.hud.msg('Need ⚡'+cost.toLocaleString()+' ARAYA Energy (⚡)');return;}
    _localEnergy-=cost; _tmBk('Gem bot', -cost);
    S.gemBots=(S.gemBots||0)+1;
    persist();
    S.hud.msg('🤖 Gem Bot #'+S.gemBots+' installed! Hire workers to operate it.');
    openBuilding('gemwarehouse');
  }

  function buyGemBotTen(){
    if(!S.gemWarehouse){S.hud.msg('Build the Gem Warehouse first.');return;}
    var space=GEM_MINE_MAX_BOTS-(S.gemBots||0);
    var qty=Math.min(10,space);
    if(qty<=0){S.hud.msg('Warehouse full — 100 gem bots max.');return;}
    var cost=EP(GEM_MINE_BOT_COST*qty);
    if(playerEnergy()<cost){S.hud.msg('Need ⚡'+cost.toLocaleString()+' ARAYA Energy (⚡) for '+qty+' bots');return;}
    _localEnergy-=cost; _tmBk('Gem bots ×10', -cost);
    S.gemBots=(S.gemBots||0)+qty;
    persist();
    S.hud.msg('🤖 '+qty+' Gem Bots installed! Total: '+S.gemBots);
    openBuilding('gemwarehouse');
  }

  /* ── Gem Mine: hire / fire gem workers ── */
  function hireGemWorker(){
    if(!S.gemWarehouse){S.hud.msg('Build the Gem Warehouse first.');return;}
    if((S.gemBots||0)===0){S.hud.msg('Buy Gem Bots before hiring workers.');return;}
    var maxWorkers=Math.ceil((S.gemBots||0)/GEM_MINE_BOTS_PER_WORKER);
    if((S.gemWorkers||0)>=maxWorkers){S.hud.msg('Already have enough workers for '+S.gemBots+' bots.');return;}
    var cost=EP(GEM_MINE_WORKER_HIRE_COST);
    if(playerEnergy()<cost){S.hud.msg('Need ⚡'+cost.toLocaleString()+' Energy to hire a gem worker.');return;}
    _localEnergy-=cost; _tmBk('Gem worker hired', -cost);
    S.gemWorkers=(S.gemWorkers||0)+1;
    persist();
    S.hud.msg('👷 Gem worker hired! They operate '+Math.min(GEM_MINE_BOTS_PER_WORKER,S.gemBots)+' bots.');
    openBuilding('gemwarehouse');
  }

  function fireGemWorker(){
    if((S.gemWorkers||0)===0){S.hud.msg('No gem workers to let go.');return;}
    S.gemWorkers=Math.max(0,(S.gemWorkers||0)-1);
    persist();
    S.hud.msg('Gem worker let go. Active bots: '+_activeBotCount());
    openBuilding('gemwarehouse');
  }

  /* ── Gem Mine: collect gem vault ── */
  function collectGemVault(){
    var keys=Object.keys(S.gemVault||{});
    if(!keys.length){S.hud.msg('No cut gems in the Gem Vault yet.');return;}
    var moved=0;
    keys.forEach(function(k){ S.vault[k]=(S.vault[k]||0)+(S.gemVault[k]||0); moved+=(S.gemVault[k]||0); delete S.gemVault[k]; });
    persist();
    S.hud.msg('📦 Moved '+moved+' cut gems to your Bank vault. Sell them at the Bank!');
    openBuilding('gemwarehouse');
  }


  /* ── Procedural canvas textures ── */
  function _tex(c){ var THREE=S.THREE; var t=new THREE.CanvasTexture(c); if(THREE.sRGBEncoding!==undefined)t.encoding=THREE.sRGBEncoding; return t; }
  function _skyTexture(){ var c=document.createElement('canvas'); c.width=8; c.height=256; var x=c.getContext('2d'); var g=x.createLinearGradient(0,0,0,256); g.addColorStop(0,'#3f7fc0'); g.addColorStop(0.55,'#9cc2e0'); g.addColorStop(0.82,'#e6cfa4'); g.addColorStop(1,'#f0dcb8'); x.fillStyle=g; x.fillRect(0,0,8,256); return _tex(c); }
  function _sandTex(base){ var c=document.createElement('canvas'); c.width=256;c.height=256; var x=c.getContext('2d'); x.fillStyle=base||'#d8b57f'; x.fillRect(0,0,256,256); for(var i=0;i<3400;i++){ x.fillStyle='rgba('+(100+Math.random()*90|0)+','+(70+Math.random()*60|0)+','+(35+Math.random()*40|0)+','+(0.10+Math.random()*0.22)+')'; var s=1+Math.random()*2; x.fillRect(Math.random()*256,Math.random()*256,s,s); } var t=_tex(c); t.wrapS=t.wrapT=S.THREE.RepeatWrapping; t.repeat.set(30,30); return t; }
  function _woodTex(base){ var c=document.createElement('canvas'); c.width=256;c.height=256; var x=c.getContext('2d'); x.fillStyle=base; x.fillRect(0,0,256,256); for(var p=0;p<256;p+=32){ x.fillStyle='rgba(30,16,6,0.55)'; x.fillRect(0,p,256,3); x.fillStyle='rgba(0,0,0,0.10)'; x.fillRect(0,p+3,256,7); } for(var i=0;i<140;i++){ x.strokeStyle='rgba(55,32,10,'+(0.05+Math.random()*0.13)+')'; x.beginPath(); var yy=Math.random()*256; x.moveTo(Math.random()*256,yy); x.lineTo(Math.random()*220+36,yy+(Math.random()-0.5)*5); x.stroke(); } var t=_tex(c); t.wrapS=t.wrapT=S.THREE.RepeatWrapping; return t; }
  /* ── Cave environment (ameo-style enclosed rock cavern, r128) ───────────────
     A procedural rock albedo/bump texture + a noise-displaced enclosing dome
     shell (BackSide) so the player is INSIDE real rock walls that curve up to a
     ceiling — not standing in an open pit. Paired with a player-following torch
     (see buildScene/loop) so the cavern reveals as you move, the way the ameo
     "cave" sketch does. No external assets — runs offline. */
  function _rockTex(base, speckle){
    var SZ=512; // high-res for crisp cave walls
    var c=document.createElement('canvas'); c.width=SZ; c.height=SZ; var x=c.getContext('2d');
    x.fillStyle=base||'#4b453d'; x.fillRect(0,0,SZ,SZ);
    // mottled rock patches — more ellipses for larger canvas
    for(var i=0;i<2600;i++){ var g=(28+Math.random()*74|0); x.fillStyle='rgba('+g+','+((g-6)|0)+','+((g-12)|0)+','+(0.05+Math.random()*0.18).toFixed(3)+')';
      var s=4+Math.random()*30; x.beginPath(); x.ellipse(Math.random()*SZ,Math.random()*SZ,s,s*0.60,Math.random()*3,0,Math.PI*2); x.fill(); }
    // dark fracture cracks — more and longer for 512
    for(var k=0;k<160;k++){ x.strokeStyle='rgba(10,8,6,'+(0.10+Math.random()*0.30).toFixed(3)+')'; x.lineWidth=0.4+Math.random()*2.0; x.beginPath();
      var px=Math.random()*SZ, py=Math.random()*SZ; x.moveTo(px,py);
      for(var seg=0;seg<5;seg++){ px+=(Math.random()-0.5)*90; py+=(Math.random()-0.5)*90; x.lineTo(px,py); } x.stroke(); }
    // light mineral vein streaks for realism
    for(var v2=0;v2<18;v2++){ x.strokeStyle='rgba('+(180+Math.random()*50|0)+','+(160+Math.random()*40|0)+','+(100+Math.random()*60|0)+','+(0.04+Math.random()*0.08).toFixed(3)+')'; x.lineWidth=1+Math.random()*3;
      x.beginPath(); var vx=Math.random()*SZ, vy=Math.random()*SZ; x.moveTo(vx,vy); for(var vs=0;vs<6;vs++){ vx+=(Math.random()-0.5)*120; vy+=(Math.random()-0.5)*30; x.lineTo(vx,vy); } x.stroke(); }
    // mineral speckle (gem = glittering, rock = ore flecks)
    if(speckle){ for(var m=0;m<400;m++){ x.fillStyle=speckle[(Math.random()*speckle.length)|0]; var ss=0.6+Math.random()*2.2; x.fillRect(Math.random()*SZ,Math.random()*SZ,ss,ss); } }
    var t=_tex(c); t.wrapS=t.wrapT=S.THREE.RepeatWrapping; t.repeat.set(5,5); return t;
  }
  // Build the enclosing cavern shell + instanced stalactites/stalagmites.
  function _buildCaveShell(scene, isGem){
    var THREE=S.THREE, R=46;   // radius comfortably encloses the ~±48 walk area
    var geo=new THREE.IcosahedronGeometry(R, 8); // detail=8 → smooth organic walls (was 4)
    // 5-octave FBM for organic rock displacement (same technique as cave-experience.html)
    function _fbm(nx,ny,nz){ var v=0,a=0.5,f=1.0; for(var o=0;o<5;o++){ v+=a*Math.sin(nx*f*1.7+ny*f*1.3)*Math.cos(nz*f*1.9-ny*f*0.7); f*=2.03; a*=0.5; } return v; }
    var pos=geo.attributes.position, v=new THREE.Vector3(), col=[];
    var base=isGem?{r:0.16,g:0.10,b:0.30}:{r:0.34,g:0.31,b:0.27};
    for(var i=0;i<pos.count;i++){
      v.set(pos.getX(i),pos.getY(i),pos.getZ(i));
      var n=v.clone().normalize();
      // layered fbm → lumpy organic rock walls
      var d=_fbm(n.x*2.1,n.y*2.1,n.z*2.1)*4.2 + _fbm(n.x*5.3,n.y*5.3,n.z*5.3)*1.4;
      v.multiplyScalar(1+d/R);
      v.y*=0.46;                                  // squash into a low, wide cavern
      pos.setXYZ(i,v.x,v.y,v.z);
      var shade=0.68+0.32*Math.sin(n.y*4.0+n.x*3.0);
      col.push(base.r*shade, base.g*shade, base.b*shade);
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
    geo.computeVertexNormals();
    var tex=_rockTex(isGem?'#221838':'#463f38', isGem?['#c070ff','#6a40c0','#33e0b0','#ffd060']:['#8a7a55','#a89868','#57503f','#c9a24a']);
    var mat=new THREE.MeshStandardMaterial({ map:tex, bumpMap:tex, bumpScale:isGem?0.40:0.55, vertexColors:true,
      roughness:1, metalness:isGem?0.22:0.05, side:THREE.BackSide,
      emissive:isGem?0x160a30:0x000000, emissiveIntensity:isGem?0.35:0 });
    var shell=new THREE.Mesh(geo,mat); shell.position.y=2.0; scene.add(shell); S.caveShell=shell;
    // Instanced stalactites (ceiling) + stalagmites (floor) — more for richer atmosphere
    // Gem mine gets fewer stone ones since crystal formations are handled separately
    var N=isGem?40:90;
    var coneGeo=new THREE.ConeGeometry(0.6,4.6,6);
    var forMat=new THREE.MeshStandardMaterial({ map:tex, bumpMap:tex, bumpScale:0.22,
      color:isGem?0x3a2a60:0x5b5348, roughness:1, metalness:isGem?0.2:0.04, flatShading:true });
    var inst=new THREE.InstancedMesh(coneGeo,forMat,N*2), dummy=new THREE.Object3D(), idx=0;
    for(var s2=0;s2<N;s2++){
      var ang=s2*2.399963229, rad=13+((s2*7)%30);
      // hang from the true dome ceiling height at this radius (matches the squashed shell)
      var cy=2 + 0.46*Math.sqrt(Math.max(0, R*R - rad*rad)) - 1.2;
      dummy.position.set(Math.cos(ang)*rad, cy, Math.sin(ang)*rad);
      var sc=0.5+((s2*13)%10)*0.12; dummy.scale.set(sc, 0.7+((s2*11)%8)*0.14, sc);
      dummy.rotation.set(Math.PI, s2*0.7, 0); dummy.updateMatrix(); inst.setMatrixAt(idx++,dummy.matrix);
      var ang2=ang+1.2, rad2=15+((s2*5)%28);
      dummy.position.set(Math.cos(ang2)*rad2, 0.0, Math.sin(ang2)*rad2);
      var sc2=0.42+((s2*17)%9)*0.13; dummy.scale.set(sc2, 0.6+((s2*7)%7)*0.16, sc2);
      dummy.rotation.set(0, s2*0.9, 0); dummy.updateMatrix(); inst.setMatrixAt(idx++,dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate=true; inst.castShadow=false; inst.receiveShadow=false; scene.add(inst); S.caveFormations=inst;
    return shell;
  }
  function _stoneTex(){ var c=document.createElement('canvas'); c.width=256;c.height=256; var x=c.getContext('2d'); x.fillStyle='#6f6a62'; x.fillRect(0,0,256,256); for(var r=0;r<8;r++)for(var q=0;q<8;q++){ var ox=(r%2)*16; x.fillStyle='hsl(30,'+(6+Math.random()*8|0)+'%,'+(34+Math.random()*16|0)+'%)'; x.beginPath(); x.ellipse(q*32+16+ox,r*32+16,14,11,0,0,Math.PI*2); x.fill(); } var t=_tex(c); t.wrapS=t.wrapT=S.THREE.RepeatWrapping; t.repeat.set(2,2); return t; }
  function _shingleTex(){ var c=document.createElement('canvas'); c.width=128;c.height=128; var x=c.getContext('2d');
    x.fillStyle='#4a3421'; x.fillRect(0,0,128,128);
    for(var row=0;row<8;row++){ for(var col=0;col<8;col++){ var ox=(row%2)*8;
      x.fillStyle='hsl(22,'+(22+Math.random()*10|0)+'%,'+(15+Math.random()*9|0)+'%)';
      x.beginPath(); x.arc(col*16+8+ox,row*16+14,8,Math.PI,0); x.lineTo(col*16+16+ox,row*16+16); x.lineTo(col*16+ox,row*16+16); x.fill(); } }
    var t=_tex(c); t.wrapS=t.wrapT=S.THREE.RepeatWrapping; t.repeat.set(2,2); return t; }
  function _signTex(text,aspect){ var kk=K(); if(kk) return kk.signTexture(text,{aspect:aspect||5.9}); var c=document.createElement('canvas'); c.width=512;c.height=128; var x=c.getContext('2d'); x.fillStyle='#b58c58'; x.fillRect(0,0,512,128); for(var p=64;p<512;p+=64){ x.fillStyle='rgba(70,45,15,0.30)'; x.fillRect(p,0,3,128); } var fs=Math.min(66,Math.floor(760/Math.max(4,text.length))); x.fillStyle='#33200c'; x.font='bold '+fs+'px Georgia,serif'; x.textAlign='center'; x.textBaseline='middle'; x.fillText(text,256,70); x.strokeStyle='#33200c'; x.lineWidth=6; x.strokeRect(6,6,500,116); return _tex(c); }
  // Colours are authored as sRGB hex; convert to linear so the sRGB output shows the intended (not washed-out) colour.
  function _lin(c){ var col=new S.THREE.Color(c); return col.convertSRGBToLinear ? col.convertSRGBToLinear() : col; }
  function mesh(geo,color,x,y,z){ var m=new S.THREE.Mesh(geo,new S.THREE.MeshStandardMaterial({color:_lin(color),roughness:0.85,metalness:0,flatShading:true})); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; return m; }
  function texMesh(geo,map,x,y,z){ var m=new S.THREE.Mesh(geo,new S.THREE.MeshStandardMaterial({map:map,bumpMap:map,bumpScale:0.05,roughness:0.92,metalness:0})); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; return m; }
  /* TerraMine 3D Kit (terramine-3d-kit.js): realistic models, textures, labels */
  function K(){ var k=global.TM3D; if(!k||!S||!S.THREE) return null; if(K._t!==S.THREE){ k.init(S.THREE); K._t=S.THREE; } return k; }
  function label(text){ var kk=K(); if(kk) return kk.label(text,{height:0.66}); var THREE=S.THREE; var c=document.createElement('canvas'); c.width=256;c.height=64; var x=c.getContext('2d'); x.fillStyle='rgba(0,0,0,0.55)'; x.fillRect(0,0,256,64); x.font='bold 26px system-ui'; x.fillStyle='#ffd86b'; x.textAlign='center'; x.textBaseline='middle'; x.fillText(text,128,34); var s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c)})); s.scale.set(3.4,0.85,1); return s; }
  function liveLabel(){ var THREE=S.THREE, c=document.createElement('canvas'); c.width=256; c.height=72; var s=new THREE.Sprite(new THREE.SpriteMaterial({map:_tex(c),transparent:true,depthWrite:false})); s.scale.set(2.5,0.74,1); s.userData={canvas:c,ctx:c.getContext('2d'),text:''}; return s; }
  function setLiveLabel(s,text){
    if(!s||!s.userData||s.userData.text===text) return;
    var c=s.userData.canvas, x=s.userData.ctx;
    s.userData.text=text||'';
    x.clearRect(0,0,c.width,c.height);
    if(!text){ s.material.map.needsUpdate=true; return; }
    x.fillStyle='rgba(10,8,6,0.74)'; x.fillRect(10,10,c.width-20,c.height-20);
    x.strokeStyle='rgba(255,216,107,0.9)'; x.lineWidth=3; x.strokeRect(10,10,c.width-20,c.height-20);
    var em=(String(text).match(/[\uD800-\uDBFF]|[\u2600-\u27BF]/g)||[]).length, fs=26, maxW=c.width-40;
    do { x.font='bold '+fs+'px system-ui'; if(x.measureText(text).width+em*fs*0.45<=maxW) break; fs-=2; } while(fs>12);
    x.fillStyle='#fff1b4'; x.textAlign='center'; x.textBaseline='middle'; var _sh=0; try{ var _m=x.measureText(text); if(_m.width<=maxW && isFinite(_m.actualBoundingBoxLeft) && isFinite(_m.actualBoundingBoxRight)) _sh=(_m.actualBoundingBoxLeft-_m.actualBoundingBoxRight)/2; }catch(_){} x.fillText(text,c.width*0.5+_sh,c.height*0.56,maxW);
    s.material.map.needsUpdate=true;
  }
  /** How many worker figures to draw: the whole crew (phones up to 24 to stay inside their graphics memory). */
  function _visibleWorkerCap(){ return S._mobile ? 24 : CREW.MAX_WORKERS; }
  /** Where a worker appears: the door of their bunkhouse (spread across the bunkhouses), the train for a new hire,
   *  the campfire for the first two (who sleep by the fire), or the tunnel mouth underground. */
  function _workerSpawnSpot(i){
    var h=(S.gridInfo&&S.gridInfo.half)||5.6;
    if(S.mineType==='rock'||S.mineType==='gem') return {x:(Math.random()-0.5)*2, z:(S.minerStartZ!=null?S.minerStartZ:h)+0.6+Math.random()};
    if(S._fromTrain>0){ S._fromTrain--; return {x:-(h+1.6)+(Math.random()-0.5), z:-(h+10.6)+0.8}; }
    var nh=S.houses||0; if(i<2 || !nh) return {x:(Math.random()-0.5)*4, z:h+2+Math.random()};
    var bh=_bunkhousePos(), k=(i-2)%nh; return {x:bh.x-k*4.6+(Math.random()-0.5)*0.8, z:bh.z+2.4};
  }
  /** Keep one figure per worker: add them one at a time (a short stagger, so the camp loads smoothly), remove extras. */
  function _reconcileWorkers(now){
    if(!S.scene||!S.gridInfo) return; var want=Math.min(S.workers||0,_visibleWorkerCap()), L=S.workerNpcs||(S.workerNpcs=[]);
    while(L.length>want){ var W=L.pop(); try{ S.scene.remove(W.g); }catch(_){} }
    for(var k=0;k<3 && L.length<want && now>=(S._spawnAt||0);k++){   // at most 3 per frame (catches up on slow phones)
      var i=L.length, wr=workerRoleByIndex(i), vr=(wr==='jeweler'?'jeweler':(wr==='drill'?'drill':'mine')), sp=_workerSpawnSpot(i);
      var g=npcMesh(S.scene, sp.x, sp.z, {role:vr}); S.npcs.pop();   // workers animate separately from idle NPCs
      L.push({g:g, tx:0, tz:0, t:0, task:'idle', phase:Math.random()*Math.PI*2});
      S._spawnAt=Math.max(S._spawnAt||0, now-2000)+(L.length<4?250:(S._mobile?900:600));   // the first few right away, then one every ~0.6 s
    }
  }
  function _ensureWorkerBadge(W){
    if(!W||!W.g) return null;
    if(W.badge) return W.badge;
    var b=liveLabel();
    b.position.set(0,2.55,0);
    b.visible=false;
    W.g.add(b);
    W.badge=b;
    return b;
  }
  function _workerProductionRate(W){
    if(!W||!S) return 0;
    var condF=_mineHealth()/100;
    if(W.role==='mine') return (perMinerPerMin()/60)*condF;
    if(W.role==='jeweler') return (perJewelerPerMin()/60)*condF;
    if(W.role==='drill' && S.drill>0 && (S.workerJobs.drill||0)>0 && (S.cond.drill||100)>25 && (S.fuel||0)>0){
      return ((S.drill*2*((S.cond.drill||100)/100))/3600) / Math.max(1,S.workerJobs.drill||1);
    }
    return 0;
  }
  function _workerProductionText(W){
    var amt=W&&W.shiftProduced||0;
    return (W&&W.role==='drill'?'🪨 ':'⚡ ') + (amt<10?amt.toFixed(1):Math.round(amt));
  }

  /* ── Environment props ── */
  function _addMesas(scene){ var THREE=S.THREE;
    for(var i=0;i<10;i++){ var a=(i/10)*Math.PI*2+0.35, r=15+((i*53)%20), dist=60+((i*29)%48);
      var col=new THREE.Color().setHSL(0.065+((i*13)%10)*0.004,0.48,0.40+((i*7)%10)*0.014);
      var mat=new THREE.MeshStandardMaterial({color:col,roughness:1,flatShading:true});
      var g=new THREE.Group();
      var m=new THREE.Mesh(_jitterGeo(new THREE.CylinderGeometry(r*0.62,r,r*(0.9+((i*11)%10)*0.06),9,3),r*0.09),mat); m.position.y=r*0.42; g.add(m);
      if(i%2===0){ var m2=new THREE.Mesh(new THREE.CylinderGeometry(r*0.28,r*0.55,r*0.5,6),mat); m2.position.y=r*0.92; g.add(m2); }
      g.position.set(Math.cos(a)*dist,-1.5,Math.sin(a)*dist); scene.add(g); }
    for(var k=0;k<6;k++){ var rk=1.1+((k*17)%10)*0.26, ang=k*1.13, dd=20+((k*31)%18);
      var bx0=Math.cos(ang)*dd, bz0=Math.sin(ang)*dd; if(bx0>6 && bz0<0.5){ bx0+=14; }   // keep boulders out of the drill yard / helipad (back-right)
      var rock=mesh(_jitterGeo(new THREE.DodecahedronGeometry(rk,1),rk*0.28),0xc08a58,bx0,rk*0.38,bz0); rock.scale.y=0.72; scene.add(rock); } }
  function cactus(scene,x,z){ var THREE=S.THREE,g=new THREE.Group(); var mat=new THREE.MeshStandardMaterial({color:0x3e7a3a,roughness:1,flatShading:true});
    var tr=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.2,1.6,8),mat); tr.position.y=0.8; tr.castShadow=true; g.add(tr);
    var arm=new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.12,0.7,8),mat); arm.position.set(0.34,1.05,0); arm.rotation.z=-0.55; arm.castShadow=true; g.add(arm);
    g.position.set(x,0,z); scene.add(g); return g; }
  function wheelbarrow(scene,x,z,rot){ var THREE=S.THREE,g=new THREE.Group();
    var kk=K(); if(kk){ var wb=kk.wheelbarrow({load:true}); if(S.envMap) kk.applyEnv(wb,S.envMap,0.6); wb.position.set(x,0,z); wb.rotation.y=rot||0; scene.add(wb); return wb; }
    var body=mesh(new THREE.BoxGeometry(1.1,0.42,0.75),0x2f4f43,0,0.55,0); body.rotation.z=-0.07; g.add(body);
    var wheel=mesh(new THREE.CylinderGeometry(0.26,0.26,0.1,12),0x14100c,0.6,0.26,0); wheel.rotation.x=Math.PI/2; g.add(wheel);
    [-0.28,0.28].forEach(function(hz){ var hnd=mesh(new THREE.CylinderGeometry(0.035,0.035,0.9,6),0x6b4a2a,-0.72,0.52,hz); hnd.rotation.z=1.25; g.add(hnd); });
    [[-0.42,0.28],[-0.42,-0.28]].forEach(function(lp){ g.add(mesh(new THREE.BoxGeometry(0.06,0.34,0.06),0x3a2f28,lp[0],0.17,lp[1])); });
    for(var i=0;i<5;i++){ g.add(mesh(new THREE.DodecahedronGeometry(0.13,0),0x6a5844,(i*0.19)-0.4,0.82,((i*37)%10-5)*0.05)); }
    g.position.set(x,0,z); g.rotation.y=rot||0; scene.add(g); return g; }

  /* ── Town buildings ── */
  /* Solid camp structures: building bodies (oriented boxes; porches stay walkable) + round machinery */
  var SOLID_R={furnace:1.3, oilrig:1.7, drill:1.2, well:0.9, tepee:1.7};
  // mine entrance hillsides + arch posts (local x, z, radius); the doorway itself is handled by the planks
  var PORTAL_SOLIDS=[[-1.1,0,0.3],[1.1,0,0.3],[0,-6,4.4],[0,-10.5,6.2],[5,-9,4.1],[-2.2,-2.2,1.2],[2.2,-2.2,1.2]];
  function _campBlocked(x,z){
    var b=S&&S.buildings; if(!b) return false; var pad=0.35;
    var all=Object.keys(b).map(function(k){ return b[k]; }).concat(S.houseMeshes||[]);   // buildings + bunkhouses
    for(var ai2=0;ai2<all.length;ai2++){ var g=all[ai2]; if(!g||!g.userData) continue; var u=g.userData, dx=x-g.position.x, dz=z-g.position.z;
      if(u.foot){ var th=g.rotation.y, c=Math.cos(th), sn=Math.sin(th), lx=dx*c-dz*sn, lz=dx*sn+dz*c, f=u.foot;
        if(Math.abs(lx)>=f.hw+pad || Math.abs(lz)>=f.hd+pad) continue;          // outside the building
        var I=f.interior; if(!I) return true;                                   // solid building
        if(Math.abs(lx)<0.42 && lz>I.hd-0.3) continue;                          // through the doorway
        if(Math.abs(lx)>I.hw-0.28 || Math.abs(lz)>I.hd-0.28) return true;        // walls
        for(var si=0;si<I.solids.length;si++){ var q=I.solids[si]; if(Math.abs(lx-q.x)<q.hw+0.22 && Math.abs(lz-q.z)<q.hd+0.22) return true; }
        continue; }
      else if(u.solids){ var th2=g.rotation.y, c2=Math.cos(th2), s2=Math.sin(th2), px=dx*c2-dz*s2, pz=dx*s2+dz*c2;
        if(u.planks && u.planks.visible && Math.abs(px)<1.3 && pz>-0.7 && pz<0.4){ S._blockedBy=u.kind; return true; }   // boarded doorway
        if(!(u.planks&&u.planks.visible) && Math.abs(px)<0.95 && pz>-0.7) continue;                                 // open doorway
        for(var q2=0;q2<u.solids.length;q2++){ var sd=u.solids[q2], ex=px-sd[0], ez=pz-sd[1]; if(ex*ex+ez*ez<sd[2]*sd[2]){ S._blockedBy=null; return true; } } }
      else if(SOLID_R[u.kind] && dx*dx+dz*dz<SOLID_R[u.kind]*SOLID_R[u.kind]) return true; }
    return false;
  }
  function building(scene,x,z,o){ var THREE=S.THREE,g=new THREE.Group();
    var kk=K();
    if(kk){
      var WALKIN={store:1,bank:1,merchant:1}, inside=WALKIN[o.kind]?o.kind:null;
      var W0=o.w||4.6,H0=o.h||3.2,D0=o.d||(inside?5.0:4.2), st=o.stories||(H0>4.6?2:1);
      var bg=kk.westernBuilding({w:W0,h:st===2?H0*0.82:H0,d:D0,stories:st,sign:o.sign,base:o.base,paint:o.kind==='bank'?'#6d7f86':(o.kind==='merchant'?'#8a3b2a':null),lit:true,interior:inside});
      g.add(bg); if(S.envMap) kk.applyEnv(bg,S.envMap,0.8);
      S.windowMats=S.windowMats||[]; bg.traverse(function(m){ if(m.isMesh&&m.material&&m.material.emissive&&m.material.emissiveIntensity>0&&m.material.metalness>=0.4&&S.windowMats.indexOf(m.material)<0) S.windowMats.push(m.material); }); g.position.set(x,0,z); g.rotation.y=Math.atan2(-x,-z); scene.add(g);
      var lk=label(o.label); lk.position.set(x,H0+2.3,z); scene.add(lk);
      g.userData={kind:o.kind, foot:{hw:W0/2, hd:D0/2, interior:bg.userData.interior||null}}; return g;
    }
    var wood=_woodTex(o.base||'#8a6238');
    var W=o.w||4.6,H=o.h||3.2,D=o.d||4.2;
    g.add(texMesh(new THREE.BoxGeometry(W,H,D),wood,0,H/2,0));
    (function(){ var sh=_shingleTex();
      var roof=new THREE.Mesh(new THREE.BoxGeometry(W+0.7,0.26,D+0.7),new THREE.MeshStandardMaterial({map:sh,bumpMap:sh,bumpScale:0.06,roughness:1}));
      roof.position.y=H+0.13; roof.castShadow=roof.receiveShadow=true; g.add(roof); })();
    if(o.stories===2){ g.add(mesh(new THREE.BoxGeometry(W+0.15,0.16,D+0.15),0x4a3421,0,H*0.5,0));
      [-W/4,W/4].forEach(function(px){ g.add(mesh(new THREE.BoxGeometry(0.8,1.0,0.06),0x101c26,px,H*0.72,D/2+0.05)); g.add(mesh(new THREE.BoxGeometry(0.94,1.14,0.04),0x3a2a16,px,H*0.72,D/2+0.03)); }); }
    var aw=mesh(new THREE.BoxGeometry(W+0.4,0.14,1.7),0x5a4128,0,H*(o.stories===2?0.44:0.62),D/2+0.85); aw.rotation.x=0.12; g.add(aw);
    [-W/2+0.35,W/2-0.35].forEach(function(px){ g.add(mesh(new THREE.CylinderGeometry(0.08,0.1,H*(o.stories===2?0.42:0.6),8),0x6b4a2a,px,H*(o.stories===2?0.21:0.3),D/2+1.5)); });
    g.add(mesh(new THREE.BoxGeometry(0.95,1.75,0.08),0x241608,0,0.87,D/2+0.05));
    [-W/4-0.45,W/4+0.45].forEach(function(px){ g.add(mesh(new THREE.BoxGeometry(0.8,0.92,0.06),0x101c26,px,H*0.34,D/2+0.05)); g.add(mesh(new THREE.BoxGeometry(0.94,1.06,0.04),0x3a2a16,px,H*0.34,D/2+0.03)); });
    var sp=new THREE.Mesh(new THREE.PlaneGeometry(W*0.88,0.68),new THREE.MeshStandardMaterial({map:_signTex(o.sign),roughness:0.9})); sp.position.set(0,H-0.52,D/2+0.06); g.add(sp);
    g.add(mesh(new THREE.BoxGeometry(W+0.8,0.22,2.6),0x5f4527,0,0.11,D/2+1.0));
    [-1,1].forEach(function(side){ var rx=side*(W/2-0.3), rl=1.1;
      g.add(mesh(new THREE.BoxGeometry(0.06,0.05,rl),0x6b4a2a,rx,0.72,D/2+0.9));
      for(var bi=0;bi<3;bi++) g.add(mesh(new THREE.CylinderGeometry(0.02,0.02,0.5,5),0x6b4a2a,rx,0.45,D/2+0.5+bi*0.4)); });
    g.position.set(x,0,z); g.rotation.y=Math.atan2(-x,-z); scene.add(g);
    var l=label(o.label); l.position.set(x,H+1.35,z); scene.add(l);
    g.userData={kind:o.kind}; return g; }
  function furnaceMesh(scene,x,y,z){ var THREE=S.THREE,g=new THREE.Group();
    var kk=K();
    if(kk){
      var stone=kk.mat(kk.tex.rock({base:'#8a8076',repeat:[2,2]}),{roughness:1,bump:0.12}), brick=kk.mat(kk.tex.brick({base:'#8a4b36'}),{roughness:0.95,bump:0.04});
      var iron=new THREE.MeshStandardMaterial({color:0x2a2724,metalness:0.7,roughness:0.55});
      var fb=new THREE.Group();
      var dome=new THREE.Mesh(new THREE.SphereGeometry(1.2,20,12,0,Math.PI*2,0,Math.PI/2),stone); dome.position.y=0.35; dome.scale.set(1,1.15,1); dome.castShadow=dome.receiveShadow=true; fb.add(dome);
      var base=new THREE.Mesh(new THREE.CylinderGeometry(1.3,1.45,0.45,20),stone); base.position.y=0.22; base.castShadow=true; fb.add(base);
      // Firebox: a brick porch built out from the dome with a real opening you can see into
      var pillarL=new THREE.Mesh(new THREE.BoxGeometry(0.24,0.9,0.7),brick); pillarL.position.set(-0.45,0.45,1.5); pillarL.castShadow=true; fb.add(pillarL);
      var pillarR=pillarL.clone(); pillarR.position.x=0.45; fb.add(pillarR);
      var lintel=new THREE.Mesh(new THREE.BoxGeometry(1.14,0.26,0.7),brick); lintel.position.set(0,1.0,1.5); lintel.castShadow=true; fb.add(lintel);
      var arch=new THREE.Mesh(new THREE.TorusGeometry(0.33,0.07,8,18,Math.PI),brick); arch.position.set(0,0.62,1.86); fb.add(arch);
      var hearth=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.1,0.75),stone); hearth.position.set(0,0.05,1.5); fb.add(hearth);
      var cavity=new THREE.Mesh(new THREE.PlaneGeometry(0.68,0.88),new THREE.MeshBasicMaterial({color:0x0c0402})); cavity.position.set(0,0.48,1.17); fb.add(cavity);
      var sootMat=new THREE.MeshStandardMaterial({color:0x1a0f0a,roughness:1,side:THREE.DoubleSide});
      var roofIn=new THREE.Mesh(new THREE.PlaneGeometry(0.68,0.7),sootMat); roofIn.rotation.x=Math.PI/2; roofIn.position.set(0,0.87,1.5); fb.add(roofIn);
      // coal bed + flames (animated in the frame loop)
      var coalMat=new THREE.MeshStandardMaterial({color:0x1a0805,emissive:0xff2a00,emissiveIntensity:0.4,roughness:0.95});
      for(var cb=0;cb<9;cb++){ var coal=new THREE.Mesh(new THREE.DodecahedronGeometry(0.04+((cb*7)%5)*0.008,0),coalMat); coal.position.set(-0.24+(cb%3)*0.24+((cb*13)%5)*0.01,0.14,1.32+Math.floor(cb/3)*0.13); fb.add(coal); }
      S.furnaceCoal=coalMat; S.furnaceFlames=[];
      [[-0.14,1.34],[0.0,1.42],[0.15,1.32],[-0.05,1.55],[0.1,1.58]].forEach(function(c,i){
        var fm=new THREE.MeshBasicMaterial({color:i%2?0xffb22a:0xff5a12,transparent:true,opacity:0.85,blending:THREE.AdditiveBlending,depthWrite:false});
        var fl2=new THREE.Mesh(new THREE.ConeGeometry(0.11,0.4,10,1,true),fm); fl2.position.set(c[0],0.32,c[1]); fl2.userData={ph:i*1.7,base:0.32}; fb.add(fl2); S.furnaceFlames.push(fl2); });
      var glowMat=new THREE.MeshBasicMaterial({color:0xff6a1a,transparent:true,opacity:0.0,blending:THREE.AdditiveBlending,depthWrite:false}); var glow=new THREE.Mesh(new THREE.PlaneGeometry(0.66,0.8),glowMat); glow.position.set(0,0.45,1.19); fb.add(glow); S.furnaceGlow=glowMat;
      var doorPiv=new THREE.Group(); doorPiv.name='furnaceDoor'; doorPiv.position.set(-0.4,0.48,1.9); fb.add(doorPiv);   // hinged on the left of the firebox mouth
      var door=new THREE.Mesh(new THREE.BoxGeometry(0.8,0.92,0.05),iron); door.position.set(0.4,0,0); door.castShadow=true; doorPiv.add(door);
      var hnd=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.18,0.06),iron); hnd.position.set(0.68,0,0.05); doorPiv.add(hnd);
      doorPiv.rotation.y=-1.75;   // open (swung back against the brickwork) until bars are smelting
      var chim=new THREE.Mesh(new THREE.BoxGeometry(0.46,2.4,0.46),brick); chim.position.set(0,2.2,-0.45); chim.castShadow=true; fb.add(chim);
      var cap=new THREE.Mesh(new THREE.BoxGeometry(0.58,0.1,0.58),iron); cap.position.set(0,3.42,-0.45); fb.add(cap);
      var bellows=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.25,0.35),kk.mat(kk.tex.planks({base:'#5a3a1e'}),{})); bellows.position.set(-1.3,0.3,0.4); fb.add(bellows);
      g.add(fb); S.furnaceBody=fb; if(!S.furnaceBuilt) setGhost(fb,true);
      var fl=new THREE.PointLight(0xff7a1a,0,7); fl.position.set(0,0.6,2.0); g.add(fl); S.furnaceLight=fl;
      // Output table: finished bars stack here until collected
      var tbl=new THREE.Group(); var tw=kk.mat(kk.tex.planks({base:'#6a4a26'}),{});
      var ttop=new THREE.Mesh(new THREE.BoxGeometry(1.4,0.08,0.8),tw); ttop.position.y=0.82; ttop.castShadow=true; tbl.add(ttop);
      [[-0.62,-0.33],[0.62,-0.33],[-0.62,0.33],[0.62,0.33]].forEach(function(c){ var lg=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.82,0.08),tw); lg.position.set(c[0],0.41,c[1]); tbl.add(lg); });
      var ingotMold=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.06,0.18),iron); ingotMold.position.set(0.4,0.89,0.28); tbl.add(ingotMold);
      tbl.position.set(-2.7,0,1.5); tbl.rotation.y=0.25; tbl.userData={kind:'furnacebars',bars:[]}; g.add(tbl); S._furnaceTable=tbl; setTimeout(function(){ try{ if(S) _renderFurnaceTable(); }catch(_){} },0);   // show bars already waiting · bar table sits LEFT of the first furnace (extra furnaces line up to the right)
      g.position.set(x,0,z); scene.add(g);
      var lt=label('🧱 BARS — tap to collect'); lt.scale.multiplyScalar(0.32); lt.position.set(x-2.7,1.9,z+1.5); scene.add(lt); S._furnaceTableLabel=lt; lt.visible=false;
      setTimeout(_renderFurnaceTable,0);
      if(S.smokeFX){ S.furnaceSmoke=S.smokeFX.emitter(x,3.5,z-0.45,{rate:1.6,size:0.5,grow:3,life:6,color:0x8a847c,opacity:0.5}); }
      var lf=label('🔥 FURNACE'); lf.position.set(x,4.2,z); scene.add(lf); g.userData={kind:'furnace'}; return g;
    }
    var stoneTex=_stoneTex(); var stone=new THREE.MeshStandardMaterial({map:stoneTex,bumpMap:stoneTex,bumpScale:0.08,roughness:1});
    var fbody=new THREE.Group();
    var dome=new THREE.Mesh(new THREE.SphereGeometry(1.15,10,7,0,Math.PI*2,0,Math.PI/2),stone); dome.position.y=0.28; dome.castShadow=dome.receiveShadow=true; fbody.add(dome);
    var base=new THREE.Mesh(new THREE.CylinderGeometry(1.28,1.42,0.4,10),stone); base.position.y=0.2; base.castShadow=true; fbody.add(base);
    fbody.add(mesh(new THREE.BoxGeometry(0.62,0.6,0.5),0x120a06,0,0.55,1.0));
    var chim=new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.3,1.0,8),stone); chim.position.y=1.75; chim.castShadow=true; fbody.add(chim);
    g.add(fbody); S.furnaceBody=fbody; if(!S.furnaceBuilt) setGhost(fbody,true);
    var fl=new THREE.PointLight(0xff7a1a,0,7); fl.position.set(0,0.7,1.0); g.add(fl); S.furnaceLight=fl;
    g.position.set(x,0,z); scene.add(g);
    var l=label('🔥 FURNACE'); l.position.set(x,2.7,z); scene.add(l); g.userData={kind:'furnace'}; return g; }
  // Extra furnaces: the same brick-and-stone design as the first one (cloned), lined up to the RIGHT
  // of the bar table so they never cover the spot where finished bars appear.
  function _extraFurnacePos(n){ var half=S.gridInfo.half; return { x: half+3 + n*3.3, z: half+5 }; }
  function _addExtraFurnaceMesh(n){ var THREE=S.THREE, pos=_extraFurnacePos(n);
    var g=new THREE.Group();
    if(S.furnaceBody){
      var body=S.furnaceBody.clone(true);
      body.traverse(function(m){ if(m.isMesh && m.userData && m.userData._origMat){ m.material=m.userData._origMat; } });   // never inherit the build-preview wireframe
      body.visible=true; g.add(body);
      body.traverse(function(m){ if(m.userData && m.userData.ph!=null && S.furnaceFlames) S.furnaceFlames.push(m); });       // flames flicker with the first furnace
      if(S.smokeFX){ var em=S.smokeFX.emitter(pos.x,3.5,pos.z-0.45,{rate:1.4,size:0.5,grow:3,life:6,color:0x8a847c,opacity:0.5}); (S.extraFurnaceSmoke=S.extraFurnaceSmoke||[]).push(em); }
    } else {
      var stoneTex=_stoneTex(); var stone=new THREE.MeshStandardMaterial({map:stoneTex,bumpMap:stoneTex,bumpScale:0.08,roughness:1});
      var dome=new THREE.Mesh(new THREE.SphereGeometry(1.0,10,7,0,Math.PI*2,0,Math.PI/2),stone); dome.position.y=0.24; g.add(dome);
      var base=new THREE.Mesh(new THREE.CylinderGeometry(1.12,1.26,0.36,10),stone); base.position.y=0.18; g.add(base);
      g.add(mesh(new THREE.BoxGeometry(0.54,0.52,0.44),0x120a06,0,0.48,0.88));
      var chim=new THREE.Mesh(new THREE.CylinderGeometry(0.17,0.26,0.85,8),stone); chim.position.y=1.55; g.add(chim);
    }
    g.position.set(pos.x, 0, pos.z); S.scene.add(g); g.userData={kind:'furnace'};
    var lf=label('🔥 FURNACE '+(n+1)); lf.scale.multiplyScalar(0.8); lf.position.set(pos.x,4.2,pos.z); S.scene.add(lf);
    (S.extraFurnaces=S.extraFurnaces||[]).push(g); if(S.buildings) S.buildings['furnace_'+n]=g; }
  /* Extra drills (Ryan 2026-10-13): an exact copy of the first drill, lined up to the LEFT of it as seen from the bank,
     one after another (drill 2 left of drill 1, drill 3 left of drill 2 …), in front of where the drill crew stands.
     After 10 a second line starts one step further back from the bank. */
  function _addExtraDrillMesh(n){ var THREE=S.THREE; var half=S.gridInfo.half, src=S.buildings&&S.buildings.drill, g;
    if(src){ g=src.clone(true);
      g.traverse(function(m){ if(m.isMesh && m.userData && m.userData._origMat){ m.material=m.userData._origMat; } if(m.isMesh && m.material && m.material.wireframe){ m.material=m.material.clone(); m.material.wireframe=false; m.material.opacity=1; m.material.transparent=false; } if(m.isLight) m.intensity=0; if(m.isSprite) m.visible=false; });
      g.visible=true; }
    else { g=new THREE.Group(); g.add(mesh(new THREE.BoxGeometry(1.4,0.12,1.4),0x5f4527,0,0.06,0)); }
    var P=_extraDrillPos(n,half); g.position.set(P.x, 0, P.z); if(src) g.rotation.y=src.rotation.y;
    S.scene.add(g); g.userData={kind:'drill',drillIdx:n}; if(S.buildings) S.buildings['drill_'+n]=g;
    var l=label('🛠️ DRILL '+(n+1)); l.scale.multiplyScalar(0.8); l.position.set(P.x, 4.4, P.z); S.scene.add(l); S._extraDrills=(S._extraDrills||[]); S._extraDrills[n]=g; }
  function _extraDrillPos(n,half){   // drill yard: lines of 8 from drill 1 back toward the mountains; the next line starts 3.6 to the right
    var src=S.buildings&&S.buildings.drill, d0=src?src.position:{x:half+5,z:-(half+4)};
    var line=Math.floor(n/8), k=n%8;
    return { x: d0.x + line*3.6, z: d0.z - k*3.6 };
  }



  /* Permanent plot improvements bought on the map (Assay Shack … Processing Plant)
     appear as real structures in the camp — the "houses & hotels" of the claim. */
  function _buildPlotImprovements(scene,half){
    var kk=K(); var imp=(S.plot&&S.plot.improvements)||{}; if(!kk) return;
    var THREE=S.THREE, spots=[[half+17,8,-Math.PI/2],[half+17,15,-Math.PI/2],[-(half+17),-4,Math.PI/2],[half+3,half+15,Math.PI],[-(half+3),half+16,Math.PI]];
    var defs={
      assay_shack:{sign:'ASSAY SHACK',w:3.4,h:2.8,d:3.2,base:'#7a5634'},
      bunkhouse:{sign:"MINERS' BUNKHOUSE",w:5.2,h:3.0,d:4.0,base:'#6e4e2e'},
      stamp_mill:{sign:'STAMP MILL',w:5.6,h:4.6,d:5.0,base:'#5f4a36',stories:2},
      headframe:{frame:true},
      processing_plant:{sign:'PROCESSING PLANT',w:7.2,h:5.4,d:6.0,base:'#56483c',stories:2,paint:'#7d8a8f'}
    };
    var i=0;
    ['assay_shack','bunkhouse','stamp_mill','headframe','processing_plant'].forEach(function(id){
      if(!imp[id]) return; var sp=spots[i++]; if(!sp) return; var d=defs[id], g=new THREE.Group();
      if(d.frame){
        // timber headframe: two A-frames, sheave wheel and hoist house
        var t1=kk.timberSet(2.4,7.5); g.add(t1); var t2=kk.timberSet(2.4,7.5); t2.position.z=-2.2; g.add(t2);
        var bm=new THREE.MeshStandardMaterial({color:0x5a3c20,roughness:1}); [-1,1].forEach(function(sd){ var br=new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.12,8.6,8),bm); br.position.set(sd*1.2,4.1,1.6); br.rotation.x=-0.42; br.castShadow=true; g.add(br); });
        var sheave=kk.wheel(0.9,12,new THREE.MeshStandardMaterial({color:0x3a3f45,metalness:0.8,roughness:0.4})); sheave.position.set(0,8.2,-1.1); sheave.rotation.y=Math.PI/2; g.add(sheave); S._sheave=sheave;
        var hoist=kk.westernBuilding({sign:'HOIST',w:3,h:2.6,d:2.8,base:'#6a4a2a',chimney:true}); hoist.position.set(0,0,-6.5); hoist.rotation.y=Math.PI; g.add(hoist);
      } else {
        g.add(kk.westernBuilding({sign:d.sign,w:d.w,h:d.h,d:d.d,base:d.base,stories:d.stories,paint:d.paint,lit:true}));
      }
      if(S.envMap) kk.applyEnv(g,S.envMap,0.8);
      g.position.set(sp[0],0,sp[1]); g.rotation.y=sp[2]; scene.add(g);
      var lb=label((IMPROVEMENT_ICONS[id]||'🏗️')+' '+(d.sign||'HEADFRAME')); lb.position.set(sp[0],(d.h||8)+2.6,sp[1]); scene.add(lb);
    });
  }
  /* ── Day / night: real-time 16-minute cycle; ghosts drift through town after dark ── */
  var DAY_CYCLE_MS=16*60*1000;
  function _buildNightWorld(scene,half){
    var kk=K(), THREE=S.THREE; if(!kk) return;
    var n=700, pos=new Float32Array(n*3);
    for(var i=0;i<n;i++){ var th=Math.random()*Math.PI*2, ph=Math.acos(Math.random()*0.95), r=330; pos[i*3]=Math.sin(ph)*Math.cos(th)*r; pos[i*3+1]=Math.cos(ph)*r*0.8+20; pos[i*3+2]=Math.sin(ph)*Math.sin(th)*r; }
    var sg=new THREE.BufferGeometry(); sg.setAttribute('position',new THREE.BufferAttribute(pos,3));
    S.stars=new THREE.Points(sg,new THREE.PointsMaterial({color:0xffffff,size:1.6,sizeAttenuation:false,transparent:true,opacity:0,depthWrite:false,fog:false})); scene.add(S.stars);
    var mc=document.createElement('canvas'); mc.width=mc.height=128; var mx=mc.getContext('2d'); var mg=mx.createRadialGradient(64,64,10,64,64,64); mg.addColorStop(0,'rgba(235,240,255,1)'); mg.addColorStop(0.45,'rgba(220,228,255,0.9)'); mg.addColorStop(0.5,'rgba(200,210,255,0.25)'); mg.addColorStop(1,'rgba(200,210,255,0)'); mx.fillStyle=mg; mx.fillRect(0,0,128,128);
    S.moon=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(mc),transparent:true,opacity:0,fog:false,depthWrite:false})); S.moon.scale.set(34,34,1); scene.add(S.moon);
    S.ghosts=[];
    var tints=[0xcfe8ff,0xd8ffe9,0xe6d8ff,0xcfe8ff,0xfff0d0,0xd8ffe9];
    for(var gi=0;gi<6;gi++){ var gh=kk.ghost({color:tints[gi]}); gh.visible=false; scene.add(gh);
      S.ghosts.push({g:gh, r:10+gi*3.2+Math.random()*3, sp:(0.05+Math.random()*0.05)*(gi%2?1:-1), a:Math.random()*6.3, cx:(Math.random()-0.5)*6, cz:(Math.random()-0.5)*6+(gi===5?8:0), ph:Math.random()*9}); }
  }
  function _dayFactor(){ var p=(Date.now()%DAY_CYCLE_MS)/DAY_CYCLE_MS, elev=Math.sin(p*Math.PI*2); return {p:p, elev:elev, d:Math.max(0,Math.min(1,(elev+0.12)/0.3))}; }
  function _dayNightTick(now,dt){
    if(S.mineType!=='sand'||!S.sun||S._ocean) return;   // under the sea the light stays deep-water blue
    var df=_dayFactor(), d=df.d, night=1-d, ang=df.p*Math.PI*2, THREE=S.THREE;
    S.sun.position.set(Math.cos(ang)*70, Math.max(6,df.elev*75), 20);
    var warm=Math.max(0,1-Math.abs(df.elev)*3);            // sunrise / sunset glow
    S.sun.intensity=1.6*d; S.sun.color.setRGB(1,0.9-warm*0.25,0.75-warm*0.4);
    if(S.hemi){ S.hemi.intensity=0.05+0.29*d; S.hemi.color.setRGB(0.66-0.3*night,0.8-0.3*night,0.93); }
    if(S.ambient) S.ambient.intensity=0.02+0.16*d;
    if(S.fill){ S.fill.intensity=0.05+0.17*d; S.fill.position.set(-Math.cos(ang)*60, 50, -30); }   // doubles as moonlight
    if(S.renderer) S.renderer.toneMappingExposure=0.92*(0.45+0.55*d);
    if(S.skyDome){ var c=S.skyDome.material.color; c.setRGB(0.07+0.93*d+warm*0.25, 0.08+0.92*d+warm*0.05, 0.16+0.84*d-warm*0.2); }
    if(S.scene.fog){ S.scene.fog.color.setRGB(0.05+0.84*d+warm*0.1, 0.06+0.68*d, 0.1+0.47*d); }
    if(S.sunDisc){ S.sunDisc.visible=d>0.05; S.sunDisc.position.set(Math.cos(ang)*140, Math.max(-20,df.elev*120), -120); if(S.sunHalo){ S.sunHalo.visible=S.sunDisc.visible; S.sunHalo.position.copy(S.sunDisc.position); S.sunHalo.position.z+=1; } }
    if(S.stars) S.stars.material.opacity=Math.max(0,night-0.15)*0.95;
    if(S.moon){ S.moon.material.opacity=night*0.95; S.moon.position.set(-Math.cos(ang)*140, Math.max(20,-df.elev*110), -140); }
    if(S.lampPosts) S.lampPosts.forEach(function(l,i){ var L=l.userData&&l.userData.light; if(L) L.intensity=(0.25+1.8*night)*(0.92+Math.sin(now*0.013+i)*0.06); });
    if(S.windowMats) S.windowMats.forEach(function(m){ m.emissiveIntensity=0.1+1.6*night; });
    if(S.campFireLight) S.campFireLight.distance=8+10*night;
    // ghosts come out after dark
    if(S.ghosts){ var ga=Math.max(0,Math.min(1,(night-0.45)/0.3)), kk=K();
      S.ghosts.forEach(function(G2,i){
        G2.a+=G2.sp*dt; var x=G2.cx+Math.cos(G2.a)*G2.r, z=G2.cz+Math.sin(G2.a)*G2.r, y=0.35+Math.sin(now*0.0012+G2.ph)*0.35;
        // a poofed ghost comes back: after a moment it rises out of the mountains and drifts down into camp
        if(G2.gone){ if(now<G2.gone){ G2.g.visible=false; return; } G2.gone=0; var ma=Math.random()*Math.PI*2; G2.enter={x:Math.cos(ma)*46, z:Math.sin(ma)*46, t0:now, dur:14000+Math.random()*8000}; }
        if(G2.enter){ var u=(now-G2.enter.t0)/G2.enter.dur; if(u>=1) G2.enter=null; else { var e=u*u*(3-2*u); x=G2.enter.x+(x-G2.enter.x)*e; z=G2.enter.z+(z-G2.enter.z)*e; y=y+(1-e)*7; } }
        var mp=S.miner&&S.miner.position;
        if(mp && ga>0.3 && !G2.enter){ var dx=x-mp.x, dz=z-mp.z; if(dx*dx+dz*dz<0.8*0.8){ G2.gone=now+2500; if(S.smokeFX&&S.smokeFX.burst) S.smokeFX.burst(x,1.0,z,16); S.hud.msg('👻 Poof! The ghost dissolves into smoke… (another one is already drifting down from the hills)'); } }
        G2.g.position.set(x, y, z);
        G2.g.rotation.y=Math.atan2(-Math.sin(G2.a)*G2.sp, Math.cos(G2.a)*G2.sp)+(G2.sp>0?0:Math.PI);
        var flick=0.75+0.25*Math.sin(now*0.0021+G2.ph*3);
        if(kk) kk.ghostTick(G2.g, now, ga*flick);
      });
      _merlinGhostSpells(now, ga, dt);
    }
  }
  /* After dark Merlin guards the camp: every few seconds he aims his staff at the nearest ghost in range and
     zaps it with an energy bolt — poof, just like when you walk into one. */
  function _merlinGhostSpells(now, ga, dt){
    var fp=S.buildings&&S.buildings.factoryportal, M=fp&&fp.userData.merlin, F3=global.TMFactory3D; if(!M||!F3||!F3.merlinCast) return;
    var THREE=S.THREE, wp=S._mwp||(S._mwp=new THREE.Vector3()); M.getWorldPosition(wp);
    if(S._mFace!=null){ var dfy=Math.atan2(Math.sin(S._mFace-M.rotation.y),Math.cos(S._mFace-M.rotation.y)); M.rotation.y+=dfy*Math.min(1,(dt||0.016)*5); if(now>S._mFaceUntil){ S._mFace=-1.05; if(Math.abs(dfy)<0.02) S._mFace=null; } }
    if(ga<0.3 || (S._mSpellAt && now-S._mSpellAt<2500)) return;
    var best=null, bd=9.5*9.5;   // he only zaps ghosts that wander close to him and the factory
    (S.ghosts||[]).forEach(function(G2){ if(G2.gone||!G2.g.visible) return; var dx=G2.g.position.x-wp.x, dz=G2.g.position.z-wp.z, d2=dx*dx+dz*dz; if(d2<bd){ bd=d2; best=G2; } });
    if(!best) return;
    S._mSpellAt=now;
    var tgt=best.g.position.clone(); tgt.y+=0.9;
    var loc=fp.worldToLocal(tgt.clone()); S._mFace=Math.atan2(loc.x-M.position.x, loc.z-M.position.z); S._mFaceUntil=now+2600;
    F3.merlinCast(M, tgt, S.scene, function(){
      if(best.gone) return; best.gone=Date.now()+3000; best.enter=null;
      if(S.smokeFX&&S.smokeFX.burst) S.smokeFX.burst(best.g.position.x,1.0,best.g.position.z,22);
      var mp=S.miner&&S.miner.position; if(mp && Math.hypot(mp.x-wp.x, mp.z-wp.z)<40 && (!S._mMsgAt||Date.now()-S._mMsgAt>20000)){ S._mMsgAt=Date.now(); S.hud.msg('🧙 Merlin zaps a ghost with his staff — poof!'); }
    }, { dur: 1000, color: 0xb9f6ff });
  }
  var IMPROVEMENT_ICONS={assay_shack:'⚗️',bunkhouse:'🛏️',stamp_mill:'🏭',headframe:'🏗️',processing_plant:'🏨'};
  function trainMesh(scene,x,y,z){ var THREE=S.THREE,g=new THREE.Group();
    var kk=K();
    if(kk){
      var rails=kk.railSegment(40,1.3); rails.rotation.y=Math.PI/2; rails.position.x=-10; g.add(rails);
      var rails2=kk.railSegment(40,1.3); rails2.rotation.y=Math.PI/2; rails2.position.x=-50; g.add(rails2);   // the line runs on out past the hills
      // …and into a tunnel through a rocky ridge: a timbered portal with a dark bore, so the train
      // visibly steams INTO the hill (and back out) instead of clipping through a mountainside
      (function(){
        var rockM=new THREE.MeshStandardMaterial({color:0x7d6f5e,roughness:1,flatShading:true});
        var ridge=new THREE.Mesh(_jitterGeo(new THREE.SphereGeometry(8,12,9,0,Math.PI*2,0,Math.PI/2),0.6),rockM);
        ridge.scale.set(1.05,0.85,1.35); ridge.position.set(-49.6,-0.2,0); g.add(ridge);   // set back so no rock pokes into the black bore
        var ridge2=new THREE.Mesh(_jitterGeo(new THREE.ConeGeometry(6,9,8),0.7),rockM); ridge2.position.set(-52,3.4,-5.5); g.add(ridge2);
        var ridge3=new THREE.Mesh(_jitterGeo(new THREE.ConeGeometry(5,8,7),0.6),rockM); ridge3.position.set(-51,3.0,6.2); g.add(ridge3);
        var bore=new THREE.Mesh(new THREE.PlaneGeometry(2.7,3.3), new THREE.MeshBasicMaterial({color:0x050403,side:THREE.DoubleSide}));
        bore.rotation.y=Math.PI/2; bore.position.set(-40.0,1.65,0); bore.renderOrder=2; g.add(bore);
        var depth=new THREE.Mesh(new THREE.BoxGeometry(6,3.3,2.7), new THREE.MeshBasicMaterial({color:0x020202,side:THREE.BackSide}));
        depth.position.set(-43.2,1.65,0); g.add(depth);                                    // the dark tunnel bore going in
        var tim=new THREE.MeshStandardMaterial({color:0x5a3c22,roughness:0.95});
        [-1.45,1.45].forEach(function(zz){ var post=new THREE.Mesh(new THREE.BoxGeometry(0.35,3.6,0.35),tim); post.position.set(-39.9,1.8,zz); g.add(post); });
        var lintel=new THREE.Mesh(new THREE.BoxGeometry(0.4,0.4,3.6),tim); lintel.position.set(-39.9,3.7,0); g.add(lintel);
        var stoneM=new THREE.MeshStandardMaterial({color:0x8e8577,roughness:1,flatShading:true});
        for(var sb=0;sb<9;sb++){ var a=Math.PI*sb/8, st=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.55,0.6),stoneM); st.position.set(-39.7,1.75+Math.sin(a)*2.35,Math.cos(a)*2.05); st.rotation.x=-a+Math.PI/2; g.add(st); }   // stone arch ring
        if(kk.label){ try{ var tl=kk.label('⛰️ TUNNEL', {height:0.4}); tl.position.set(-39.6,4.55,0); tl.rotation.y=Math.PI/2; g.add(tl); }catch(e){} }
      })();
      var L=kk.locomotive(); var lg=new THREE.Group(); L.group.scale.setScalar(1.05); lg.add(L.group);
      var car=kk.oreCar({gauge:0.96}); car.scale.setScalar(1.35); car.position.set(8.8,0,0); car.rotation.y=0; lg.add(car);
      g.add(lg); if(S.envMap) kk.applyEnv(g,S.envMap,1); S.locoMesh=lg; S.locoWheels=L.wheels; S.locoSmoke=L.smoke;
      g.position.set(x,0,z); g.rotation.y=0.35; scene.add(g); S.trainGroup=g;
      var lt=label('🚂 TRAIN'); lt.position.set(x,5.2,z); scene.add(lt); g.userData={kind:'train'}; return g;
    }
    for(var i=-6;i<=6;i++){ g.add(mesh(new THREE.BoxGeometry(0.5,0.07,2.0),0x4a2f18,i*1.15,0.04,0)); }
    [-0.7,0.7].forEach(function(rz){ g.add(mesh(new THREE.BoxGeometry(15,0.09,0.12),0x777f88,0,0.12,rz)); });
    var loco=new THREE.Group();
    var boiler=mesh(new THREE.CylinderGeometry(0.62,0.62,2.4,14),0x27313b,-0.5,1.05,0); boiler.rotation.z=Math.PI/2; loco.add(boiler);
    loco.add(mesh(new THREE.BoxGeometry(1.3,1.5,1.4),0x5a2020,1.15,1.15,0));
    loco.add(mesh(new THREE.BoxGeometry(1.4,0.18,1.55),0x241a12,1.15,2.0,0));
    loco.add(mesh(new THREE.CylinderGeometry(0.15,0.26,0.72,10),0x14100c,-1.25,1.95,0));
    var cow=mesh(new THREE.ConeGeometry(0.55,0.8,4),0x3a2f28,-1.95,0.5,0); cow.rotation.z=-Math.PI/2; loco.add(cow);
    [-1.2,-0.2,0.9].forEach(function(wx){ [-0.66,0.66].forEach(function(wz){ var wh=mesh(new THREE.CylinderGeometry(0.34,0.34,0.1,12),0x0d0d0d,wx,0.36,wz); wh.rotation.x=Math.PI/2; loco.add(wh); }); });
    g.add(loco); S.locoMesh=loco; g.position.set(x,0,z); g.rotation.y=0.35; scene.add(g);
    var l=label('🚂 TRAIN'); l.position.set(x,3.2,z); scene.add(l); g.userData={kind:'train'}; return g; }
  function oilRigMesh(scene,x,y,z){ var THREE=S.THREE,g=new THREE.Group();
    var kk=K();
    if(kk){
      var tim=kk.mat(kk.tex.woodGrain({base:'#5e4128',repeat:[1,4]}),{roughness:1}), iron=new THREE.MeshStandardMaterial({color:0x2e2a26,metalness:0.7,roughness:0.5});
      var der=new THREE.Group(), Hh=7.5, b0=1.2, b1=0.28;
      [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(function(c){ var leg=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.1,Hh+0.1,6),tim);
        leg.position.set(c[0]*(b0+b1)/2,Hh/2,c[1]*(b0+b1)/2); leg.rotation.z=c[0]*Math.atan((b0-b1)/Hh); leg.rotation.x=-c[1]*Math.atan((b0-b1)/Hh); leg.castShadow=true; der.add(leg); });
      for(var lv=0;lv<5;lv++){ var yy=0.8+lv*1.45, w2=b0-(b0-b1)*(yy/Hh);
        [[0,1],[0,-1],[1,0],[-1,0]].forEach(function(d){ var gl=new THREE.Mesh(new THREE.BoxGeometry(d[0]?0.06:w2*2,0.06,d[0]?w2*2:0.06),tim); gl.position.set(d[0]*w2,yy,d[1]*w2); der.add(gl); });
        if(lv<4){ var xb=new THREE.Mesh(new THREE.BoxGeometry(0.04,1.7,0.04),tim); xb.position.set(0,yy+0.72,w2); xb.rotation.z=0.75; der.add(xb); var xb2=xb.clone(); xb2.rotation.z=-0.75; der.add(xb2); } }
      var crown=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.25,0.7),tim); crown.position.y=Hh+0.1; der.add(crown);
      var sheave=kk.wheel(0.28,8,iron); sheave.position.set(0,Hh+0.35,0); der.add(sheave);
      var cable=new THREE.Mesh(new THREE.CylinderGeometry(0.01,0.01,Hh-0.3,4),iron); cable.position.set(0.2,Hh/2+0.3,0); der.add(cable);
      der.position.set(-1.2,0,0); g.add(der);
      var samson=new THREE.Mesh(new THREE.BoxGeometry(0.25,2.2,0.25),tim); samson.position.set(1.2,1.1,0); g.add(samson);
      var beam=new THREE.Group(); var bb=new THREE.Mesh(new THREE.BoxGeometry(3.2,0.22,0.24),tim); beam.add(bb); var head=new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.35,0.26,12,1,false,0,Math.PI),iron); head.rotation.x=Math.PI/2; head.rotation.z=Math.PI/2; head.position.x=-1.65; beam.add(head);
      beam.position.set(1.2,2.25,0); g.add(beam); S.rigBeam=beam;
      var band=kk.wheel(0.8,10,iron); band.position.set(3.1,0.9,0.4); g.add(band); S.rigBand=band;
      var pitman=new THREE.Mesh(new THREE.BoxGeometry(0.08,1.5,0.08),iron); pitman.position.set(2.8,1.5,0.4); g.add(pitman);
      var shed=kk.westernBuilding({w:2.2,h:2.0,d:1.8,base:'#5f4630',chimney:false}); shed.position.set(3.4,0,-1.6); shed.rotation.y=Math.PI; g.add(shed);
      var tank=new THREE.Mesh(new THREE.CylinderGeometry(0.7,0.7,1.4,14),kk.mat(kk.tex.planks({base:'#4a3620',vertical:true}),{})); tank.position.set(-2.6,0.7,1.6); g.add(tank);
      [0.2,0.7,1.2].forEach(function(hy){ var hoop=new THREE.Mesh(new THREE.TorusGeometry(0.71,0.02,5,20),iron); hoop.rotation.x=Math.PI/2; hoop.position.set(-2.6,hy,1.6); g.add(hoop); });
      if(S.envMap) kk.applyEnv(g,S.envMap,0.6);
      g.position.set(x,0,z); scene.add(g);
      var lo=label('🛢️ OIL RIG'); lo.position.set(x,Hh+1.4,z); scene.add(lo); g.userData={kind:'oilrig'}; return g;
    }
    var legMat=new THREE.MeshStandardMaterial({color:0x2e2620,roughness:0.9});
    [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(function(c){ var leg=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.1,4.4,6),legMat); leg.position.set(c[0]*0.6,2.2,c[1]*0.6); leg.rotation.x=c[1]*-0.15; leg.rotation.z=c[0]*0.15; leg.castShadow=true; g.add(leg); });
    [1.2,2.3,3.4].forEach(function(hy,i){ g.add(mesh(new THREE.BoxGeometry(1.6-i*0.36,0.09,1.6-i*0.36),0x2e2620,0,hy,0)); });
    g.add(mesh(new THREE.BoxGeometry(0.5,0.4,0.5),0x1c1712,0,4.5,0));
    var beam=mesh(new THREE.BoxGeometry(2.7,0.2,0.3),0x6b4a2a,0,4.05,0); g.add(beam); S.rigBeam=beam;
    g.add(mesh(new THREE.CylinderGeometry(0.5,0.62,0.5,10),0x3a2f28,0,0.25,0));
    g.position.set(x,0,z); scene.add(g);
    var l=label('🛢️ OIL RIG'); l.position.set(x,5.4,z); scene.add(l); g.userData={kind:'oilrig'}; return g; }
  function treeMesh(scene,x,z){ var THREE=S.THREE,g=new THREE.Group();
    // Ponderosa-style pine: tapered bark trunk + 5 jittered, drooping needle tiers
    var bark=new THREE.MeshStandardMaterial({color:_lin(0x4a3322),roughness:1,flatShading:true});
    var trunk=new THREE.Mesh(_jitterGeo(new THREE.CylinderGeometry(0.11,0.24,3.4,7,4),0.03),bark); trunk.position.y=1.7; trunk.castShadow=true; g.add(trunk);
    var gH=0.33+Math.random()*0.05, gS=0.42+Math.random()*0.12;
    for(var ti=0;ti<5;ti++){ var r=0.95-ti*0.16, h=0.9-ti*0.08;
      var col=new THREE.Color().setHSL(gH, gS, 0.16+ti*0.025+Math.random()*0.02);
      var tier=new THREE.Mesh(_jitterGeo(new THREE.ConeGeometry(r,h,8,2),0.07),new THREE.MeshStandardMaterial({color:col,roughness:0.95,flatShading:true}));
      tier.position.y=1.25+ti*0.5; tier.rotation.y=ti*0.7; tier.castShadow=true; tier.receiveShadow=true; g.add(tier); }
    var sc=0.85+Math.random()*0.45; g.scale.set(sc,sc*(0.9+Math.random()*0.3),sc); g.rotation.y=Math.random()*6.3;
    g.position.set(x,0,z); scene.add(g); g.userData={tree:true,wood:3}; return g; }
  function clayMesh(scene,x,z){ var m=mesh(new S.THREE.DodecahedronGeometry(0.45,0),0x8a5a3b,x,0.34,z); m.userData={clay:true,amt:3}; scene.add(m); return m; }

  /* ── First-person shovel viewmodel ── */
  function _buildViewmodel(){ var THREE=S.THREE,g=new THREE.Group();
    var kk=K(); if(kk){ var sv=kk.shovel({lift:0.62}); sv.scale.setScalar(1.18); if(S.envMap) kk.applyEnv(sv,S.envMap,0.7); sv.position.set(0.42,-0.46,-0.66); sv.rotation.set(-0.32,-0.26,0.14); return sv; }
    var wood=new THREE.MeshStandardMaterial({color:0x8a5a2c,roughness:0.85});
    var steel=new THREE.MeshStandardMaterial({color:0x39424e,metalness:0.7,roughness:0.32,side:THREE.DoubleSide});
    var handle=new THREE.Mesh(new THREE.CylinderGeometry(0.022,0.027,0.95,8),wood); handle.rotation.x=Math.PI/2; handle.position.z=-0.1; g.add(handle);
    var grip=new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.02,0.16,8),wood); grip.rotation.z=Math.PI/2; grip.position.z=0.38; g.add(grip);
    var blade=new THREE.Mesh(new THREE.SphereGeometry(0.16,12,8,0,Math.PI),steel);
    blade.scale.set(1,1.55,0.5); blade.rotation.x=-1.35; blade.position.set(0,-0.02,-0.68); g.add(blade);
    var collar=new THREE.Mesh(new THREE.CylinderGeometry(0.03,0.035,0.12,8),steel.clone()); collar.rotation.x=Math.PI/2; collar.position.z=-0.56; g.add(collar);
    g.traverse(function(m){ m.frustumCulled=false; });
    g.position.set(0.42,-0.46,-0.66); g.rotation.set(-0.32,-0.26,0.14);
    return g; }

  /* ── Deformable terrain ── */
  function terrainHeightAt(x,z){ if(!S||!S.tGeo) return 0;
    var half=S.tSize/2; if(x<-half||x>half||z<-half||z>half) return 0;
    var g=S.tSeg, ix=Math.round((x+half)/S.tSize*g), iz=Math.round((z+half)/S.tSize*g);
    return S.tGeo.attributes.position.getY(iz*(g+1)+ix); }
  function deformPit(cx,cz,amt,rad){ var geo=S.tGeo,pos=geo.attributes.position,col=geo.attributes.color;
    var half=S.tSize/2,g=S.tSeg,step=S.tSize/g, outer=rad*1.5;
    var minx=Math.max(0,Math.floor((cx-outer+half)/step)),maxx=Math.min(g,Math.ceil((cx+outer+half)/step));
    var minz=Math.max(0,Math.floor((cz-outer+half)/step)),maxz=Math.min(g,Math.ceil((cz+outer+half)/step));
    for(var iz=minz;iz<=maxz;iz++)for(var ix=minx;ix<=maxx;ix++){
      var vx=ix*step-half,vz=iz*step-half,d=Math.hypot(vx-cx,vz-cz);
      if(d>rad){
        // displaced sand piles up around the lip of the hole (sand-mine surface only)
        if(S.mineType==='sand'&&d<outer){ var ridx=iz*(g+1)+ix, rk=(d-rad)/(outer-rad), bump=amt*0.16*Math.sin(Math.PI*(1-rk))*(0.8+Math.random()*0.4);
          var ry0=pos.getY(ridx); if(ry0>-0.4&&ry0<0.6) pos.setY(ridx, ry0+bump); }
        continue; }
      var idx=iz*(g+1)+ix,f=0.5+0.5*Math.cos(d/rad*Math.PI);
      var y=pos.getY(idx)-amt*f; pos.setY(idx,y);
      var t=Math.min(1,-y/5);
      var P=S.pal||{r:0.85,g:0.72,b:0.52};
      var rr=P.r-0.45*t, gg=P.g-0.44*t, bb=P.b-0.36*t;
      if(y<-1.8&&y>-3.4){ rr+=0.07; gg+=0.005; bb-=0.02; }      // rust stratum
      else if(y<=-3.4&&y>-4.6){ rr-=0.04; gg-=0.02; bb+=0.03; } // clay-gray stratum
      col.setXYZ(idx,rr,gg,bb); }
    pos.needsUpdate=true; col.needsUpdate=true; geo.computeVertexNormals(); }

  /* ── Ghost system: unbuilt structures are gold wireframe blueprints ── */
  function setGhost(group, ghost){
    group.visible = true;
    group.traverse(function(m){ if(!m.isMesh) return;
      if(ghost){ if(!m.userData._origMat) m.userData._origMat = m.material;
        m.material = new S.THREE.MeshBasicMaterial({color:0xffd86b, wireframe:true, transparent:true, opacity:0.32});
        m.castShadow = false;
      } else if(m.userData._origMat){ m.material = m.userData._origMat; delete m.userData._origMat; m.castShadow = true; } });
  }

  /* ── Geometry realism helpers ── */
  function _jitterGeo(geo,amp){ var p=geo.attributes.position; for(var i=0;i<p.count;i++){ p.setXYZ(i, p.getX(i)+(Math.random()-0.5)*amp, p.getY(i)+(Math.random()-0.5)*amp*0.6, p.getZ(i)+(Math.random()-0.5)*amp); } geo.computeVertexNormals(); return geo; }
  function barrel(scene,x,z){ var THREE=S.THREE,g=new THREE.Group(); var wood=_woodTex('#7a5a30');
    var b=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.3,0.85,12),new THREE.MeshStandardMaterial({map:wood,bumpMap:wood,bumpScale:0.05,roughness:0.9})); b.position.y=0.43; b.castShadow=b.receiveShadow=true; g.add(b);
    [0.18,0.66].forEach(function(hy){ var band=new THREE.Mesh(new THREE.TorusGeometry(0.335,0.022,6,20),new THREE.MeshStandardMaterial({color:0x38322a,metalness:0.6,roughness:0.5})); band.rotation.x=Math.PI/2; band.position.y=hy; g.add(band); });
    g.position.set(x,0,z); g.rotation.y=Math.random()*6.3; scene.add(g); return g; }
  function crate(scene,x,z,s){ s=s||0.62; var wood=_woodTex('#8a6a3c');
    var c=new S.THREE.Mesh(new S.THREE.BoxGeometry(s,s,s),new S.THREE.MeshStandardMaterial({map:wood,bumpMap:wood,bumpScale:0.06,roughness:0.95}));
    c.position.set(x,s/2,z); c.rotation.y=Math.random()*0.8; c.castShadow=c.receiveShadow=true; scene.add(c); return c; }
  function lanternPost(scene,x,z){ var THREE=S.THREE,g=new THREE.Group();
    var kk=K(); if(kk){ var lp=kk.lampPost({intensity:0.55,dist:10}); lp.position.set(x,0,z); lp.rotation.y=Math.atan2(x,z)+Math.PI/2; scene.add(lp);   // arm (+x) points back toward the pit
      S.lampPosts=S.lampPosts||[]; S.lampPosts.push(lp.userData.lantern); return lp; }
    g.add(mesh(new THREE.CylinderGeometry(0.05,0.07,2.3,8),0x3a2b1a,0,1.15,0));
    g.add(mesh(new THREE.BoxGeometry(0.5,0.05,0.05),0x3a2b1a,0.2,2.2,0));
    var lamp=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.26,0.18),new THREE.MeshStandardMaterial({color:0xffd27a,emissive:0xff9a2a,emissiveIntensity:0.9,transparent:true,opacity:0.95}));
    lamp.position.set(0.42,2.05,0); g.add(lamp);
    var pl=new THREE.PointLight(0xffab4a,0.55,7); pl.position.set(0.42,2.05,0); g.add(pl);
    g.position.set(x,0,z); scene.add(g); return g; }
  function trough(scene,x,z,rot){ var THREE=S.THREE,g=new THREE.Group(); var wood=_woodTex('#6a4e2c');
    var body=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.42,0.55),new THREE.MeshStandardMaterial({map:wood,bumpMap:wood,bumpScale:0.05,roughness:0.95})); body.position.y=0.28; body.castShadow=true; g.add(body);
    var water=new THREE.Mesh(new THREE.BoxGeometry(1.34,0.05,0.4),new THREE.MeshStandardMaterial({color:0x2e5e6e,metalness:0.35,roughness:0.15})); water.position.y=0.46; g.add(water);
    g.position.set(x,0,z); g.rotation.y=rot||0; scene.add(g); return g; }
  function tumbleweed(scene){ var THREE=S.THREE;
    var geo=_jitterGeo(new THREE.IcosahedronGeometry(0.42,1),0.22);
    var tw=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x9a7d4a,roughness:1,wireframe:true}));
    tw.position.set(-40,0.42,(Math.random()-0.5)*30); tw.castShadow=true; scene.add(tw); S.tumbleweed=tw; return tw; }
  function _addClouds(scene){ var THREE=S.THREE; S.clouds=[];
    var c=document.createElement('canvas'); c.width=128;c.height=64; var x=c.getContext('2d');
    var gr=x.createRadialGradient(64,32,4,64,32,32); gr.addColorStop(0,'rgba(255,255,255,0.95)'); gr.addColorStop(1,'rgba(255,255,255,0)');
    x.fillStyle=gr; x.fillRect(0,0,128,64);
    var tex=new THREE.CanvasTexture(c);
    for(var i=0;i<5;i++){ var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,opacity:0.75,fog:false}));
      sp.scale.set(26+i*7,9+i*2,1); sp.position.set(-90+i*45,44+(i%3)*7,-60-(i%2)*40); scene.add(sp); S.clouds.push(sp); } }

  function sluiceMesh(scene,x,z){ var THREE=S.THREE,g=new THREE.Group(); var wood=_woodTex('#6a4e2c');
    var kk=K();
    if(kk){
      var pl=kk.mat(kk.tex.planks({base:'#6a4e2c',boards:4,repeat:[3,1]}),{roughness:0.95}), tim=kk.mat(kk.tex.woodGrain({base:'#5a3c22'}),{}), iron=new THREE.MeshStandardMaterial({color:0x3a3632,metalness:0.7,roughness:0.5});
      var t=new THREE.Group();
      var bottom=new THREE.Mesh(new THREE.BoxGeometry(3.6,0.06,0.62),pl); t.add(bottom);
      [0.31,-0.31].forEach(function(zz){ var sd=new THREE.Mesh(new THREE.BoxGeometry(3.6,0.3,0.05),pl); sd.position.set(0,0.13,zz); t.add(sd); });
      for(var ri=0;ri<9;ri++){ var rif=new THREE.Mesh(new THREE.BoxGeometry(0.04,0.07,0.56),iron); rif.position.set(-1.5+ri*0.38,0.06,0); t.add(rif); }
      var headbox=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.55,0.9),pl); headbox.position.set(1.95,0.25,0); t.add(headbox);
      t.position.set(0,0.95,0); t.rotation.z=-0.13; g.add(t); S.sluiceBuilt=t; if(!S.sluice) setGhost(t,true);
      [[-1.5,0.55],[0,0.78],[1.5,1.05]].forEach(function(l){ [0.38,-0.38].forEach(function(zz){ var leg=new THREE.Mesh(new THREE.BoxGeometry(0.1,l[1]*2,0.1),tim); leg.position.set(l[0],l[1],zz); leg.rotation.z=zz>0?0.05:-0.05; g.add(leg); }); var cross=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.08,0.9),tim); cross.position.set(l[0],l[1]*0.9,0); g.add(cross); });
      var pump=new THREE.Group(); pump.add(new THREE.Mesh(new THREE.BoxGeometry(0.55,0.5,0.45),iron));
      var fw=kk.wheel(0.3,8,new THREE.MeshStandardMaterial({color:0x8a2a1a,metalness:0.6,roughness:0.4})); fw.rotation.y=Math.PI/2; fw.position.set(0.35,0.12,0); pump.add(fw); S.pumpWheel=fw;
      var pipe=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,2.2,8),iron); pipe.rotation.x=Math.PI/2; pipe.position.set(0,0,1.2); pump.add(pipe);
      pump.position.set(2.7,0.3,0.4); g.add(pump);
      var flowMat=new THREE.MeshStandardMaterial({color:0x53b6d2,emissive:0x2f7f9a,emissiveIntensity:0.35,transparent:true,opacity:0.7,metalness:0.1,roughness:0.15});
      var flow=new THREE.Mesh(new THREE.BoxGeometry(3.5,0.03,0.52),flowMat); flow.position.set(0,1.02,0); flow.rotation.z=-0.13; flow.visible=false; g.add(flow); S.sluiceFlow=flow;
      var jars=new THREE.Group();
      for(var ji=0;ji<3;ji++){ var jar=new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.1,0.28,12),new THREE.MeshStandardMaterial({color:0xb7c6ce,roughness:0.2,metalness:0.1,transparent:true,opacity:0.55})); jar.position.set(-1.9+ji*0.3,0.14,0.75); jars.add(jar);
        var fill=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.075,0.14,10),new THREE.MeshStandardMaterial({color:0xc99b2e,metalness:0.8,roughness:0.3})); fill.position.set(-1.9+ji*0.3,0.07,0.75); jars.add(fill); }
      g.add(jars); S.sluiceJars=jars;
      if(S.envMap) kk.applyEnv(g,S.envMap,0.6);
      g.position.set(x,0,z); scene.add(g); var ls=label('🧺 SLUICE'); ls.position.set(x,2.5,z); scene.add(ls); g.userData={kind:'sluice'}; return g;
    }
    var run=new THREE.Mesh(new THREE.BoxGeometry(3.2,0.22,0.8),new THREE.MeshStandardMaterial({map:wood,bumpMap:wood,bumpScale:0.05,roughness:0.95}));
    run.position.set(0,0.9,0); run.rotation.z=-0.22; run.castShadow=true;
    [[-1.2,0.5],[0.2,0.75],[1.3,1.05]].forEach(function(l){ g.add(mesh(new THREE.BoxGeometry(0.1,l[1]*2,0.1),0x4a3421,l[0],l[1]*0.5+0.1,0.3)); g.add(mesh(new THREE.BoxGeometry(0.1,l[1]*2,0.1),0x4a3421,l[0],l[1]*0.5+0.1,-0.3)); });
    var t=new THREE.Group(); t.add(run); [0.3,0.9,1.5].forEach(function(rx){ var rif=mesh(new THREE.BoxGeometry(0.05,0.06,0.7),0x2a2018,rx-0.9,0.98-(rx*0.22),0); rif.rotation.z=-0.22; t.add(rif); });
    g.add(t); S.sluiceBuilt=t; if(!S.sluice) setGhost(t,true);
    g.add(mesh(new THREE.BoxGeometry(1.4,0.1,1.0),0x5f4527,0,0.05,0));
    // fuel pump: engine block + flywheel + pipe running toward the well
    var pump=new THREE.Group();
    pump.add(mesh(new THREE.BoxGeometry(0.5,0.45,0.4),0x2e343c,0,0.28,0));
    var fw=mesh(new THREE.CylinderGeometry(0.24,0.24,0.06,14),0x8a2a1a,0.33,0.4,0); fw.rotation.z=Math.PI/2; fw.material.metalness=0.6; pump.add(fw); S.pumpWheel=fw;
    pump.add(mesh(new THREE.CylinderGeometry(0.05,0.05,1.8,6),0x4a4f58,0,0.12,1.1));
    pump.position.set(1.9,0,0.4); g.add(pump);
    var flowMat=new THREE.MeshStandardMaterial({color:0x53b6d2,emissive:0x2f7f9a,emissiveIntensity:0.45,transparent:true,opacity:0.75,metalness:0.15,roughness:0.25});
    var flow=new THREE.Mesh(new THREE.BoxGeometry(2.5,0.06,0.24),flowMat); flow.position.set(0.3,1.0,0); flow.rotation.z=-0.22; flow.visible=false; g.add(flow); S.sluiceFlow=flow;
    var jars=new THREE.Group();
    for(var ji=0;ji<3;ji++){
      var jar=new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.1,0.28,10),new THREE.MeshStandardMaterial({color:0xb7c6ce,roughness:0.35,metalness:0.1,transparent:true,opacity:0.88}));
      jar.position.set(-1.3+ji*0.35,0.22,0.75); jars.add(jar);
      var fill=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.075,0.14,10),new THREE.MeshStandardMaterial({color:0xc99b2e,emissive:0x916e1c,emissiveIntensity:0.2,transparent:true,opacity:0.9}));
      fill.position.set(-1.3+ji*0.35,0.12,0.75); jars.add(fill);
    }
    g.add(jars); S.sluiceJars=jars;
    g.position.set(x,0,z); scene.add(g); var l2=label('🧺 SLUICE'); l2.position.set(x,2.4,z); scene.add(l2); g.userData={kind:'sluice'}; return g; }
  /* (Ryan 2026-10-16) A proper manual faceting machine, like the one in the Workshop: a cabinet with a splash pan and a
     flat lap spinning horizontally, a vertical mast at the back with a carriage that slides up and down it, and the quill
     (angle arm) reaching over the lap with the dop and stone at its tip. The jeweler sits on a stool in front, sweeping
     the stone left and right across the lap and lifting the mast now and then to check the facets. With Merlin's GEM BOT
     unlocked, a real Gem Bot Mini (the same model as the factory's) works on a bench beside it. */
  function facetMesh(scene,x,z){ var THREE=S.THREE,g=new THREE.Group();
    var std=function(c,m,r){ var M=new THREE.MeshStandardMaterial({color:c,metalness:m||0,roughness:r==null?0.7:r}); return M; };
    var part=function(geo,mat,px,py,pz){ var o=new THREE.Mesh(geo,mat); o.position.set(px,py,pz); o.castShadow=true; o.receiveShadow=true; return o; };
    g.add(part(new THREE.BoxGeometry(1.5,0.08,1.3),std(0x5f4527,0,0.95),0,0.04,0));                                  // plank floor
    var t=new THREE.Group();
    var cab=std(0x2f4a3f,0.25,0.55), steel=std(0xb8bec6,0.85,0.3), dark=std(0x22262c,0.6,0.5);
    t.add(part(new THREE.BoxGeometry(0.72,0.6,0.62),cab,0,0.38,0));                                                    // cabinet
    t.add(part(new THREE.BoxGeometry(0.76,0.04,0.66),dark,0,0.69,0));                                                   // deck
    var pan=part(new THREE.CylinderGeometry(0.31,0.29,0.09,24,1,true),std(0xdcdfe3,0.2,0.4),0.06,0.75,0); pan.material.side=THREE.DoubleSide; t.add(pan);   // splash pan
    var lap=part(new THREE.CylinderGeometry(0.255,0.255,0.018,32),std(0xc58a4a,0.9,0.25),0.06,0.74,0); t.add(lap); S.facetWheel=lap;   // copper lap
    lap.add(part(new THREE.CylinderGeometry(0.03,0.03,0.03,10),steel,0,0.012,0));                                        // lap nut
    t.add(part(new THREE.CylinderGeometry(0.024,0.028,0.82,10),steel,-0.27,1.08,0));                                    // mast
    t.add(part(new THREE.CylinderGeometry(0.04,0.04,0.03,10),dark,-0.27,1.5,0));                                        // mast cap
    var drip=part(new THREE.CylinderGeometry(0.06,0.05,0.12,12),std(0x7fb6d6,0.1,0.2),-0.18,1.32,-0.24); drip.material.transparent=true; drip.material.opacity=0.7; t.add(drip);   // drip tank
    t.add(part(new THREE.CylinderGeometry(0.006,0.006,0.5,5),dark,-0.04,1.05,-0.16));                                   // drip line
    var car=new THREE.Group(); car.position.set(-0.27,0.98,0); t.add(car); S.facetMast=car; S.facetMastBaseY=0.98;  // carriage (slides up/down the mast)
    car.add(part(new THREE.BoxGeometry(0.1,0.12,0.1),dark,0,0,0));
    car.add(part(new THREE.CylinderGeometry(0.012,0.012,0.12,8),steel,0.02,0.02,0.07));                                // height knob
    var quill=new THREE.Group(); quill.position.set(0.05,0,0); car.add(quill); S.facetQuill=quill;                      // pivots so the stone sweeps across the lap
    var arm=new THREE.Group(); arm.rotation.z=-0.62; quill.add(arm);                                                     // ~45° quill angle
    var qa=part(new THREE.CylinderGeometry(0.018,0.022,0.42,10),steel,0,0,0); qa.rotation.z=Math.PI/2; qa.position.x=0.21; arm.add(qa);
    var idx=part(new THREE.CylinderGeometry(0.045,0.045,0.025,24),std(0xd8b04a,0.8,0.3),0.03,0,0); idx.rotation.z=Math.PI/2; arm.add(idx);   // index gear
    var dop=part(new THREE.CylinderGeometry(0.008,0.008,0.1,8),steel,0.46,-0.02,0); dop.rotation.z=Math.PI/2; arm.add(dop);
    var gem=new THREE.Mesh(new THREE.OctahedronGeometry(0.035,0),new THREE.MeshStandardMaterial({color:0x9fd8ff,emissive:0x3f7fc0,emissiveIntensity:0.22,metalness:0.2,roughness:0.15}));
    gem.position.set(0.52,-0.02,0); arm.add(gem); S.facetMastGem=gem;
    var glow=new THREE.Mesh(new THREE.SphereGeometry(0.05,10,8),new THREE.MeshStandardMaterial({color:0xb7f3ff,emissive:0x87d8ff,emissiveIntensity:0.9,transparent:true,opacity:0.12}));
    glow.position.set(0.12,0.765,0); glow.visible=false; t.add(glow); S.facetContactGlow=glow;
    // the stool the cutter sits on (in front, where the jeweler works)
    var stool=new THREE.Group(), sw=std(0x6b4a2a,0,0.9); stool.position.set(0.92,0,0.26);
    stool.add(part(new THREE.CylinderGeometry(0.17,0.16,0.05,16),sw,0,0.5,0));
    [0,2.1,4.2].forEach(function(an){ var lg=part(new THREE.CylinderGeometry(0.018,0.022,0.5,6),sw,Math.cos(an)*0.11,0.25,Math.sin(an)*0.11); lg.rotation.z=Math.cos(an)*0.12; lg.rotation.x=-Math.sin(an)*0.12; stool.add(lg); });
    g.add(stool); S.facetStool=stool;
    g.add(t); S.facetBuilt=t; if(!S.facet) setGhost(t,true);
    // GEM BOT bench: the real Gem Bot Mini model when the Gem Bot module is loaded, otherwise a simple stand-in
    var bot=new THREE.Group(); bot.position.set(0.35,0,1.05);   // on the cutter's right, within reach of its touch screen
    bot.add(part(new THREE.BoxGeometry(0.7,0.62,0.5),std(0x4a3a28,0,0.9),0,0.31,0));
    var real=null; try{ if(global.TMGemBot && global.TMGemBot.buildLite){ real=global.TMGemBot.buildLite(THREE); real.scale.setScalar(1.9); real.position.set(0,0.63,0); real.rotation.y=Math.PI*0.75; bot.add(real); S.gemBotLite=real; try{ S.gemBotParts=global.TMGemBot.liteParts(real); }catch(_){} } }catch(e){ real=null; }
    if(!real){ bot.add(part(new THREE.BoxGeometry(0.34,0.5,0.34),std(0x2a2f38,0.4,0.5),0,0.87,0));
      var barm=part(new THREE.CylinderGeometry(0.04,0.05,0.55,8),steel,0,1.2,0.15); barm.rotation.x=0.9; bot.add(barm);
      var blap=part(new THREE.CylinderGeometry(0.16,0.16,0.03,16),std(0x4a5568,0.85,0.3),0,1.4,0.38); bot.add(blap); S.gemBotLap=blap; }
    g.add(bot); S.gemBotMesh=bot; if(!S.gemBot) setGhost(bot,true);
    g.position.set(x,0,z); scene.add(g); var l3=label('💠 FACETING'); l3.position.set(x,2.2,z); scene.add(l3); g.userData={kind:'facet'}; return g; }
  /* The cutter's rhythm at the wheel: ~11 s of sweeping the stone left↔right across the lap, then ~2.5 s lifting the mast
     to look at the facet, then back down. Shared by the jeweler's arms and the machine so they move together. */
  function _facetPhase(now){ var c=(now/1000)%13.5, lift=c<11?0:Math.sin(Math.min(1,(c-11)/2.5)*Math.PI); return { sweep: c<11?Math.sin(now*0.0042):0, lift: lift }; }
  /* Worker housing: alternating log bunkhouses and canvas tepees (bigger, lived-in). */
  function cabinMesh(scene,x,z,idx){ var THREE=S.THREE,g=new THREE.Group(); idx=idx||0;
    var std=function(c,r){ return new THREE.MeshStandardMaterial({color:_lin?_lin(c):c,roughness:r==null?0.95:r}); };
    if(idx%2===1){
      // canvas tepee: painted cover on a lodgepole frame, door flap, poles crossing at the top
      var c=document.createElement('canvas'); c.width=256; c.height=256; var x2=c.getContext('2d');
      x2.fillStyle='#e8dcc0'; x2.fillRect(0,0,256,256);
      for(var n=0;n<900;n++){ x2.fillStyle='rgba(120,100,70,'+(Math.random()*0.08)+')'; x2.fillRect(Math.random()*256,Math.random()*256,2,2); }
      [[190,'#9b2f22'],[206,'#2f4f6b'],[60,'#9b2f22']].forEach(function(b2){ x2.fillStyle=b2[1]; x2.fillRect(0,b2[0],256,9); });
      x2.fillStyle='#2f4f6b'; for(var t=0;t<256;t+=32){ x2.beginPath(); x2.moveTo(t,180); x2.lineTo(t+16,160); x2.lineTo(t+32,180); x2.fill(); }
      var tex=_tex(c); tex.wrapS=THREE.RepeatWrapping; tex.repeat.set(3,1);
      var cover=new THREE.Mesh(new THREE.ConeGeometry(2.0,4.0,16,1,true),new THREE.MeshStandardMaterial({map:tex,roughness:0.95,side:THREE.DoubleSide}));
      cover.position.y=2.0; cover.castShadow=true; g.add(cover);
      var poleM=std(0x6b4a2a,0.9);
      for(var pI=0;pI<7;pI++){ var a=pI/7*Math.PI*2, pole=new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.045,5.0,6),poleM);
        pole.position.set(Math.cos(a)*1.05,2.45,Math.sin(a)*1.05); pole.lookAt(0,6,0); pole.rotateX(Math.PI/2); g.add(pole); }
      var flap=new THREE.Mesh(new THREE.CircleGeometry(0.62,3),std(0x2a1d10)); flap.position.set(0,0.42,1.66); flap.rotation.z=Math.PI/2; flap.rotation.y=0; flap.scale.y=0.8; g.add(flap);
      g.add(mesh(new THREE.CylinderGeometry(0.08,0.08,0.5,6),0x6b4a2a,0.9,0.25,1.7));   // stake
      g.userData.kind='tepee';
    } else {
      // log bunkhouse: stacked logs, gabled shingle roof, glowing window, stovepipe, porch step
      var logM=std(0x7a5534,0.92), endM=std(0xb08860,0.9), W=3.4, D=2.8, H=2.1;
      for(var li=0;li<8;li++){ var y=0.14+li*0.26;
        [-1,1].forEach(function(sd){ var lg=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.14,W+0.3,8),logM); lg.rotation.z=Math.PI/2; lg.position.set(0,y,sd*D/2); lg.castShadow=true; g.add(lg);
          var lg2=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.14,D+0.3,8),logM); lg2.rotation.x=Math.PI/2; lg2.position.set(sd*W/2,y+0.13,0); lg2.castShadow=true; g.add(lg2); }); }
      var fill=new THREE.Mesh(new THREE.BoxGeometry(W-0.1,H,D-0.1),std(0x5a3d22)); fill.position.y=H/2; g.add(fill);
      var rs=new THREE.Shape(); rs.moveTo(-W/2-0.35,0); rs.lineTo(0,1.15); rs.lineTo(W/2+0.35,0); rs.lineTo(W/2+0.35,-0.08); rs.lineTo(0,1.07); rs.lineTo(-W/2-0.35,-0.08);
      var roofG=new THREE.ExtrudeGeometry(rs,{depth:D+0.6,bevelEnabled:false}); roofG.translate(0,0,-(D+0.6)/2);
      var roof=new THREE.Mesh(roofG,std(0x4a3421,0.9)); roof.position.y=H; roof.rotation.y=Math.PI/2; roof.castShadow=true; g.add(roof);
      var gab=new THREE.Shape(); gab.moveTo(-D/2,0); gab.lineTo(0,1.05); gab.lineTo(D/2,0);
      [-1,1].forEach(function(sd){ var gm=new THREE.Mesh(new THREE.ShapeGeometry(gab),endM); gm.position.set(sd*W/2,H,0); gm.rotation.y=sd*Math.PI/2; g.add(gm); });
      g.add(mesh(new THREE.BoxGeometry(0.75,1.5,0.08),0x2a1a0c,0.4,0.85,D/2+0.12));
      var win=new THREE.Mesh(new THREE.PlaneGeometry(0.6,0.5),new THREE.MeshStandardMaterial({color:0x2a1a08,emissive:0xffb050,emissiveIntensity:0.8})); win.position.set(-0.8,1.2,D/2+0.15); g.add(win);
      if(S.windowMats) S.windowMats.push(win.material);
      g.add(mesh(new THREE.CylinderGeometry(0.08,0.08,1.0,8),0x2e2e2e,W/2-0.5,H+1.0,-0.3));
      g.add(mesh(new THREE.BoxGeometry(1.0,0.12,0.5),0x6b4a2a,0.4,0.06,D/2+0.45));
      g.userData.foot={hw:W/2+0.1,hd:D/2+0.1,interior:null};
    }
    g.position.set(x,0,z); g.rotation.y=Math.atan2(-x,-z); g.userData.kind=g.userData.kind||'house';
    scene.add(g); return g; }
  function layTrackVisual(scene,half){ var THREE=S.THREE,g=new THREE.Group();
    for(var i=0;i<14;i++){ g.add(mesh(new THREE.BoxGeometry(0.45,0.06,1.1),0x4a2f18,0,0.03,i*1.0)); }
    [-0.4,0.4].forEach(function(rx){ g.add(mesh(new THREE.BoxGeometry(0.1,0.08,14),0x777f88,rx,0.09,6.5)); });
    g.position.set(-(half+12.5), 0, half-6); scene.add(g);
    var cart=new THREE.Group();
    cart.add(mesh(new THREE.BoxGeometry(0.9,0.5,0.7),0x3a3f46,0,0.55,0));
    for(var w=0;w<2;w++){ [-0.3,0.3].forEach(function(wx){ var wh=mesh(new THREE.CylinderGeometry(0.14,0.14,0.06,10),0x0d0d0d,wx,0.22,(w?0.25:-0.25)); wh.rotation.x=Math.PI/2; cart.add(wh); }); }
    for(var o2=0;o2<4;o2++) cart.add(mesh(new THREE.DodecahedronGeometry(0.12,0),0x6a5844,(o2%2?0.18:-0.18),0.86,(o2<2?0.15:-0.15)));
    // cart starts at mine entrance (z=half+6) and will animate outward — correct direction
    cart.position.set(-(half+12.5),0,half+6); scene.add(cart); S.cartMesh=cart; S.cartBase={x:-(half+12.5),z:half-6};
    // Winch post and cable at mine entrance end of tracks
    var wp=new THREE.Group();
    wp.add(mesh(new THREE.CylinderGeometry(0.08,0.1,1.4,8),0x4a2f18,0,0.7,0));
    wp.add(mesh(new THREE.CylinderGeometry(0.12,0.12,0.18,8),0x777f88,0,1.3,0));
    var wl=mesh(new THREE.CylinderGeometry(0.02,0.025,0.48,8),0x6e4b2b,0.16,1.45,0);
    wl.rotation.z=-0.72; wp.add(wl);
    wp.add(mesh(new THREE.SphereGeometry(0.04,8,8),0x8b9198,0.3,1.62,0));
    wp.position.set(-(half+12.5)+0.5,0,half+6.2); scene.add(wp); S.winchPost=wp;
    S.winchLever=wl;
    // Ore pile area at the outside end of tracks — rocks stacked up
    var pile=new THREE.Group();
    for(var pr=0;pr<6;pr++){ pile.add(mesh(new THREE.DodecahedronGeometry(0.2+((pr*7)%5)*0.05,0),0x7a706a,(pr%2?0.22:-0.22),0.18+Math.floor(pr/2)*0.2,((pr%3)-1)*0.18)); }
    pile.position.set(-(half+12.5),0,half-6.5); scene.add(pile); S.orePileMesh=pile;
    var pl=label('🪨 ORE PILE'); pl.position.set(-(half+12.5),1.1,half-6.5); scene.add(pl);
    pile.userData={kind:'orePile'}; S.buildings.orePile=pile;
    return g; }

  /* ── Jewelry crafting table mesh ── */
  function jewelryTableMesh(scene,x,z){ var THREE=S.THREE,g=new THREE.Group();
    var wood=new THREE.MeshStandardMaterial({map:_woodTex('#5a3a18'),roughness:0.9});
    // Table top
    var top=new THREE.Mesh(new THREE.BoxGeometry(1.8,0.1,1.0),wood); top.position.y=0.9; top.castShadow=true; g.add(top);
    // Legs
    [[-0.8,0.5],[0.8,0.5],[-0.8,-0.5],[0.8,-0.5]].forEach(function(c){
      var leg=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.9,0.1),wood); leg.position.set(c[0],0.45,c[1]); leg.castShadow=true; g.add(leg); });
    // Small anvil-like block on table
    g.add(mesh(new THREE.BoxGeometry(0.35,0.15,0.22),0x5a6068,0,1.02,0.1));
    // Pliers/tools suggestion
    g.add(mesh(new THREE.BoxGeometry(0.08,0.06,0.5),0x4a5060,-0.4,0.97,-0.1));
    // Gem tray
    g.add(mesh(new THREE.BoxGeometry(0.5,0.04,0.3),0x2a2018,0.4,0.97,0));
    var setGlow=new THREE.Mesh(new THREE.SphereGeometry(0.05,8,8),new THREE.MeshStandardMaterial({color:0x9fd8ff,emissive:0x53b7ff,emissiveIntensity:0.8,transparent:true,opacity:0.15}));
    setGlow.position.set(0.45,1.03,0.06); setGlow.visible=false; g.add(setGlow); S.jewelrySetGlow=setGlow;
    // Drawer, lamp, ring mandrel, gem trays — a proper jeweller's bench
    var drawer=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.22,0.85),wood); drawer.position.set(0,0.7,0); g.add(drawer);
    g.add(mesh(new THREE.BoxGeometry(0.3,0.05,0.02),0xc8a84b,0,0.7,0.43));
    g.add(mesh(new THREE.CylinderGeometry(0.02,0.02,0.45,6),0x3a3a3a,-0.7,1.17,-0.35));
    var lampHead=new THREE.Mesh(new THREE.ConeGeometry(0.1,0.14,10,1,true),new THREE.MeshStandardMaterial({color:0x2c4a2c,side:THREE.DoubleSide})); lampHead.position.set(-0.6,1.38,-0.3); lampHead.rotation.z=-0.8; g.add(lampHead);
    var bulb=new THREE.Mesh(new THREE.SphereGeometry(0.035,8,8),new THREE.MeshStandardMaterial({color:0xfff2c0,emissive:0xffd27a,emissiveIntensity:1.2})); bulb.position.set(-0.56,1.33,-0.28); g.add(bulb);
    g.add(mesh(new THREE.CylinderGeometry(0.015,0.04,0.3,8),0xb8b8c0,0.7,1.05,-0.3));
    [0x7cff9b,0xff6b8a,0x7fb7ff].forEach(function(c,i){ var gem=new THREE.Mesh(new THREE.OctahedronGeometry(0.035),new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:0.25,metalness:0.2,roughness:0.15})); gem.position.set(0.28+i*0.1,1.0,0.02); g.add(gem); });
    // Ghost (wireframe preview) until it's built
    if(!S.jewelryTable) setGhost(g,true);
    g.position.set(x,0,z); scene.add(g);
    var lj=label('💍 JEWELRY'); lj.position.set(x,2.75,z); scene.add(lj);   // (2026-10-16) up above the jewelers' heads
    // (2026-10-16) a small bench anvil block at each setter's place, with the gold/silver bar being worked
    [[0.66,0],[0.1,-0.3]].forEach(function(pp,si){ var blk=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.07,0.12),new THREE.MeshStandardMaterial({color:0x50555c,metalness:0.8,roughness:0.35})); blk.position.set(pp[0],0.985,pp[1]); blk.castShadow=true; g.add(blk);
      var bar=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.025,0.04),new THREE.MeshStandardMaterial({color:si?0xd8dde4:0xffcf3a,metalness:0.9,roughness:0.25,emissive:si?0x222222:0x3a2a00,emissiveIntensity:0.3})); bar.position.set(pp[0],1.035,pp[1]); g.add(bar); });
    g.userData={kind:'jewelry'}; S.buildings.jewelry=g; return g; }

  /* ── NPCs ── */
  function _npcPalette(role,o){
    var skinTones=[0xD4A17A,0xBC8B66,0xF1C9A5,0x8A5A3D,0xC99673];
    var hairTones=[0x2b2016,0x4a321e,0x6a4a2a,0x1b1410,0x3d2a1a];
    var roleLooks={
      mine:{coat:0x6b4a2f,shirt:0x3c5d73,pants:0x2e3238,hat:0x4a3018},
      jeweler:{coat:0x39465a,shirt:0xd8d0bd,pants:0x2d3138,hat:0x2a2f36},
      drill:{coat:0x5a4631,shirt:0x8d6b48,pants:0x2a2f36,hat:0x3a2d1f},
      sluice:{coat:0x4f5a42,shirt:0x9c7b50,pants:0x343b40,hat:0x473520},
      winch:{coat:0x5f3f2b,shirt:0x7e8ea2,pants:0x262d36,hat:0x2d2418},
      merchant:{coat:0x394a5a,shirt:0xc8b284,pants:0x2a2f37,hat:0x1f2630},
      storekeeper:{coat:0x5a3b22,shirt:0xb78e6a,pants:0x2f3339,hat:0x4b301e},
      bank:{coat:0x2a2f4a,shirt:0xe7e4d9,pants:0x272b33,hat:0x1c1c28},
      conductor:{coat:0x23303a,shirt:0xb7bfc8,pants:0x1f252d,hat:0x101820},
      town:{coat:0x6a5238,shirt:0xa98966,pants:0x3d3d48,hat:0x4a3018}
    };
    var base=roleLooks[role]||roleLooks.town;
    return {
      skin:o.skin||skinTones[(Math.random()*skinTones.length)|0],
      hair:o.hair||hairTones[(Math.random()*hairTones.length)|0],
      coat:o.coat||base.coat,
      shirt:o.shirt||base.shirt,
      pants:o.pants||base.pants,
      hat:o.hat||base.hat
    };
  }
  function _setToolVisibility(rig,task){
    if(!rig||!rig.tools) return;
    rig.tools.pickaxe.visible = task==='mine';
    if(rig.tools.shovel) rig.tools.shovel.visible = task==='shovel' || (task==='carryShovel' && !rig.tools.shovelCarry);   // set down while gathering ore
    if(rig.tools.shovelCarry) rig.tools.shovelCarry.visible = task==='carryShovel';   // on the shoulder while walking
    rig.tools.hammer.visible = task==='build' || (task==='jewelry' && !(rig.group && rig.group.userData && rig.group.userData._fit));
    rig.tools.bucket.visible = task==='sluice';
    rig.tools.lever.visible = task==='drill' || task==='winch';
  }
  function _animateRig(rig,task,now,dt,moving,worker){
    if(!rig) return;
    if(task==='prospect') task='mine';   // jewelers digging for their own gems swing a pick like miners
    var t=now*0.0014 + (worker&&worker.phase||0), walkAmp=moving?1:0, taskAmp=(!moving&&worker&&worker.actionPulse)?Math.min(1,worker.actionPulse):0;
    var base=rig.hipsY||0.82, ph=now*0.0095 + (worker&&worker.phase||0)*3;   // gait phase
    if(moving){
      // Walk cycle: hips bob twice per stride, pelvis sways, arms counter-swing, knees flex on the swing
      var sL=Math.sin(ph), sR=Math.sin(ph+Math.PI);
      rig.lLegUpper.rotation.x=-sL*0.42; rig.rLegUpper.rotation.x=-sR*0.42;
      rig.lLegLower.rotation.x=Math.max(0,Math.sin(ph-1.1))*0.75; rig.rLegLower.rotation.x=Math.max(0,Math.sin(ph+Math.PI-1.1))*0.75;
      rig.lArmUpper.rotation.x=sL*0.34; rig.rArmUpper.rotation.x=sR*0.34;
      rig.lArmUpper.rotation.z=-0.14; rig.rArmUpper.rotation.z=0.14;
      rig.lArmLower.rotation.x=-0.25-Math.max(0,sL)*0.3; rig.rArmLower.rotation.x=-0.25-Math.max(0,sR)*0.3;
      rig.hips.position.y=base+Math.abs(Math.cos(ph))*0.028-0.012;
      if(task==='carryShovel'){ rig.rArmUpper.rotation.x=-0.55; rig.rArmLower.rotation.x=-1.75; rig.rArmUpper.rotation.z=0.12; }   // hand up at the chest, steadying the shaft on the shoulder
      rig.hips.rotation.y=Math.sin(ph)*0.1; rig.torso.rotation.y=-Math.sin(ph)*0.14;
      rig.torso.rotation.z=Math.sin(ph)*0.035; rig.torso.rotation.x=0.06;
      rig.head.rotation.y=Math.sin(ph)*0.08; rig.head.rotation.x=-0.04;
      if(rig.jaw) rig.jaw.rotation.x=Math.max(0,Math.sin(ph*2))*0.12;       // bones rattle as they walk
    } else {
      // Idle: slow breathing sway, weight shifts, looking around — and turning to watch the player
      var br=Math.sin(t*1.6);
      rig.hips.position.y=base+br*0.004; rig.hips.rotation.y=0; rig.hips.rotation.z=Math.sin(t*0.45)*0.03;
      rig.torso.rotation.x=0.03+br*0.02; rig.torso.rotation.z=-Math.sin(t*0.45)*0.025; rig.torso.rotation.y=0;
      rig.lLegUpper.rotation.x=0.02; rig.rLegUpper.rotation.x=-0.02; rig.lLegLower.rotation.x=0.04; rig.rLegLower.rotation.x=0.02;
      rig.lArmUpper.rotation.x=0.05+Math.sin(t*0.9)*0.04; rig.rArmUpper.rotation.x=0.03-Math.sin(t*0.9)*0.04;
      rig.lArmUpper.rotation.z=-0.18; rig.rArmUpper.rotation.z=0.18; rig.lArmLower.rotation.x=-0.18; rig.rArmLower.rotation.x=-0.2;
      var lookY=Math.sin(t*0.5)*0.5, lookX=Math.sin(t*0.37)*0.08, talking=false;
      if(rig.group&&S&&S.miner){
        var gp=rig.group.position, mp=S.miner.position, dx=mp.x-gp.x, dz=mp.z-gp.z, d2=dx*dx+dz*dz;
        if(d2<64){ var want=Math.atan2(dx,dz)-rig.group.rotation.y; while(want>Math.PI) want-=Math.PI*2; while(want<-Math.PI) want+=Math.PI*2;
          lookY=Math.max(-1.1,Math.min(1.1,want)); lookX=-0.08; talking=d2<12; }
      }
      rig._lookY=(rig._lookY||0)+(lookY-(rig._lookY||0))*Math.min(1,dt*3); rig.head.rotation.y=rig._lookY; rig.head.rotation.x=lookX;
      if(rig.jaw) rig.jaw.rotation.x=talking?Math.max(0,Math.sin(now*0.018)*Math.sin(now*0.0047))*0.35:0.02;
    }
    if(rig.eyes) for(var ei=0;ei<rig.eyes.length;ei++){ var em=rig.eyes[ei]; if(em.material) em.material.opacity=0.55+0.35*Math.abs(Math.sin(now*0.003+ei*1.3)); }
    if(rig.flaps) for(var fi=0;fi<rig.flaps.length;fi++){ rig.flaps[fi].rotation.x=(moving?0.18:0.04)*Math.sin(now*(moving?0.009:0.002)+fi); }

    if(!moving && task==='restSit'){
      // sitting cross-legged by the fire, hands out to the warmth, head nodding
      var nod=Math.sin(t*0.9);
      rig.hips.position.y=base-0.5; rig.torso.rotation.x=0.22+nod*0.02; rig.torso.rotation.y=0; rig.torso.rotation.z=0;
      rig.lLegUpper.rotation.x=-1.45; rig.rLegUpper.rotation.x=-1.45; rig.lLegLower.rotation.x=1.9; rig.rLegLower.rotation.x=1.9;
      rig.lArmUpper.rotation.x=-0.75; rig.rArmUpper.rotation.x=-0.75; rig.lArmUpper.rotation.z=0.12; rig.rArmUpper.rotation.z=-0.12;
      rig.lArmLower.rotation.x=-0.35; rig.rArmLower.rotation.x=-0.35; rig.head.rotation.x=0.18+nod*0.05; rig.head.rotation.y=0;
    } else if(!moving && (task==='shovel' || task==='pickup')){
      // keyframed poses — k(u, [[u0,v0],[u1,v1],...]) eases between keys
      var k=function(u,keys){ for(var i=1;i<keys.length;i++){ if(u<=keys[i][0]){ var a=keys[i-1], b=keys[i], f=(u-a[0])/Math.max(1e-4,b[0]-a[0]); f=f*f*(3-2*f); return a[1]+(b[1]-a[1])*f; } } return keys[keys.length-1][1]; };
      if(task==='shovel'){
        // one scoop per cycle: plant & push (bent back, knees bent) → lift the load → twist and toss → recover
        var u=((worker&&worker.digClock)||0)%1;
        var bend=k(u,[[0,0.25],[0.3,0.62],[0.45,0.5],[0.6,0.3],[0.8,0.22],[1,0.25]]);
        var twist=k(u,[[0,0],[0.45,0],[0.62,0.55],[0.78,0.4],[1,0]]);
        var reach=k(u,[[0,-0.55],[0.3,-0.95],[0.45,-0.85],[0.62,-0.7],[0.8,-0.45],[1,-0.55]]);
        var knee=k(u,[[0,0.15],[0.3,0.55],[0.45,0.45],[0.6,0.2],[1,0.15]]);
        rig.hips.position.y=base-knee*0.12; rig.hips.rotation.y=twist*0.25;
        rig.torso.rotation.x=bend; rig.torso.rotation.y=twist*0.75; rig.torso.rotation.z=-0.05;
        rig.lLegUpper.rotation.x=-knee*0.55-0.12; rig.rLegUpper.rotation.x=-knee*0.4+0.18;   // staggered stance, weight on the front foot
        rig.lLegLower.rotation.x=knee*0.95; rig.rLegLower.rotation.x=knee*0.7;
        // both hands on the shaft: right hand low near the blade end, left hand up at the grip
        rig.rArmUpper.rotation.x=reach+0.2; rig.rArmUpper.rotation.z=-0.1;
        rig.rArmLower.rotation.x=k(u,[[0,-0.85],[0.3,-0.55],[0.45,-0.8],[0.62,-1.25],[0.8,-1.0],[1,-0.85]]);   // elbow bends: drive, lift, toss
        rig.lArmUpper.rotation.x=reach+0.35; rig.lArmUpper.rotation.z=0.42; rig.lArmLower.rotation.x=-0.95;
        rig.head.rotation.x=0.25+bend*0.2; rig.head.rotation.y=-twist*0.3;
        if(rig.tools&&rig.tools.shovel) rig.tools.shovel.rotation.x=k(u,[[0,0],[0.3,0.25],[0.45,0.05],[0.62,-0.35],[0.8,-0.1],[1,0]]);
      } else {
        // crouch and gather the ore from the loosened sand, then tuck it into the satchel
        var pu=Math.min(1,((worker&&worker.pickT)||0));
        var down=k(pu,[[0,0],[0.3,1],[0.7,1],[1,0.2]]);
        rig.hips.position.y=base-down*0.3; rig.torso.rotation.x=0.15+down*0.55; rig.torso.rotation.y=0;
        rig.lLegUpper.rotation.x=-down*1.1; rig.rLegUpper.rotation.x=-down*0.7; rig.lLegLower.rotation.x=down*1.6; rig.rLegLower.rotation.x=down*1.1;
        rig.lArmUpper.rotation.x=-0.25-down*0.5; rig.lArmUpper.rotation.z=0.2; rig.lArmLower.rotation.x=-0.3;
        rig.rArmUpper.rotation.x=k(pu,[[0,-0.2],[0.3,-0.8],[0.7,-0.75],[0.85,0.1],[1,0.05]]); rig.rArmUpper.rotation.z=-0.1; rig.rArmLower.rotation.x=k(pu,[[0,-0.2],[0.3,-0.25],[0.7,-0.3],[0.85,-1.2],[1,-0.3]]);
        rig.head.rotation.x=0.35*down; rig.head.rotation.y=0;
      }
    } else if(!moving && (taskAmp>0.01 || task==='drill' || task==='facet' || task==='jewelry')){   // jewelers work all the time they're at the wheel/bench
      if(task==='mine'){
        var ms=((Math.sin(t*8.5)+1)*0.5)*taskAmp;
        rig.torso.rotation.x=0.08+taskAmp*0.06; rig.lArmUpper.rotation.x=0.16+taskAmp*0.12; rig.lArmUpper.rotation.z=-0.21;
        rig.rArmUpper.rotation.x=-0.18-ms*0.95; rig.rArmUpper.rotation.z=0.28;
        rig.rArmLower.rotation.x=-0.18-ms*0.68; rig.lArmLower.rotation.x=-0.28;
      } else if(task==='facet'){
        // (Ryan 2026-10-16) seated on the stool: right hand on the quill sweeping the stone left↔right across the lap,
        // left hand steadying the mast; every so often both hands lift the mast and he leans in to check the facet
        var FP=_facetPhase(now), sw=FP.sweep, lf=FP.lift;
        rig.hips.position.y=base-0.3; rig.hips.rotation.y=0; rig.torso.rotation.x=0.3-lf*0.12; rig.torso.rotation.y=sw*0.07; rig.torso.rotation.z=0.02;
        rig.lLegUpper.rotation.x=-1.45; rig.rLegUpper.rotation.x=-1.4; rig.lLegUpper.rotation.z=-0.08; rig.rLegUpper.rotation.z=0.08;
        rig.lLegLower.rotation.x=1.5; rig.rLegLower.rotation.x=1.45;
        rig.lArmUpper.rotation.x=-1.05-lf*0.4; rig.lArmUpper.rotation.z=-0.18+sw*0.3; rig.lArmLower.rotation.x=-0.45-lf*0.25;   // fingers on the stone, sweeping
        if(S && S.gemBot){ var tap=Math.max(0,Math.sin(now*0.0045+(worker&&worker.phase||0)))*Math.max(0,Math.sin(now*0.03));     // pokes at the Gem Bot's touch screen
          rig.rArmUpper.rotation.x=-0.95; rig.rArmUpper.rotation.z=0.55; rig.rArmLower.rotation.x=-0.35-tap*0.35; }
        else { rig.rArmUpper.rotation.x=-0.35; rig.rArmUpper.rotation.z=0.12; rig.rArmLower.rotation.x=-0.95; }                // resting on his knee
        rig.head.rotation.x=0.38+lf*0.12; rig.head.rotation.y=(lf>0.3?-0.2:-sw*0.15)+(S&&S.gemBot&&Math.sin(now*0.0007)>0.75?0.6:0);   // glances over at the Gem Bot
      } else if(task==='build'){
        // (Ryan 2026-10-16) builders hammer nails into the bunkhouse frame: hammer raised high, quick strike down
        var hs=Math.pow((Math.sin(now*0.012+(worker&&worker.phase||0)*5)+1)*0.5, 3);
        rig.hips.position.y=base; rig.torso.rotation.x=0.22; rig.torso.rotation.z=0.04;
        rig.lLegUpper.rotation.x=-0.12; rig.rLegUpper.rotation.x=0.18; rig.lLegLower.rotation.x=0.14; rig.rLegLower.rotation.x=0.08;
        rig.lArmUpper.rotation.x=-0.95; rig.lArmLower.rotation.x=-0.55;            // left hand holds the plank / nail
        rig.rArmUpper.rotation.x=-2.25+hs*1.55; rig.rArmLower.rotation.x=-0.65+hs*0.35;   // right arm swings the hammer
      } else if(task==='jewelry'){
        // (Ryan 2026-10-16) at the bench: first hammering the gold/silver bar into the setting (quick strikes on the anvil
        // block), then fitting the stone — small careful pushes with both hands close together over the piece
        rig.hips.position.y=base; rig.torso.rotation.z=-0.02;
        rig.lLegUpper.rotation.x=-0.05; rig.rLegUpper.rotation.x=0.04; rig.lLegLower.rotation.x=0.06; rig.rLegLower.rotation.x=0.05;
        if(!worker || worker.jStage!=='fit'){
          var hs2=Math.pow((Math.sin(now*0.016+(worker&&worker.phase||0)*5)+1)*0.5, 3);
          rig.torso.rotation.x=0.32; rig.head.rotation.x=0.42;
          rig.lArmUpper.rotation.x=-0.7; rig.lArmUpper.rotation.z=-0.15; rig.lArmLower.rotation.x=-0.75;      // left hand holds the bar on the block
          rig.rArmUpper.rotation.x=-1.55+hs2*0.95; rig.rArmUpper.rotation.z=0.12; rig.rArmLower.rotation.x=-0.75+hs2*0.3;   // hammer up … strike
        } else {
          var fi=Math.sin(now*0.006+(worker&&worker.phase||0)*3);
          rig.torso.rotation.x=0.42; rig.head.rotation.x=0.5;
          rig.lArmUpper.rotation.x=-0.72; rig.lArmUpper.rotation.z=-0.32+fi*0.04; rig.lArmLower.rotation.x=-0.95;
          rig.rArmUpper.rotation.x=-0.72+fi*0.06; rig.rArmUpper.rotation.z=0.32; rig.rArmLower.rotation.x=-0.95-fi*0.08;
        }
      } else if(task==='drill'){
        var drillLive=!!(S && S.drill>0 && (S.workerJobs.drill||0)>0 && (S.cond.drill||100)>25);
        var _wc=S&&S._drillCycles&&S._drillCycles[(worker&&worker.drillIdx)||0], cycleLever=(_wc&&typeof _wc.leverZ==='number')?_wc.leverZ:null;
        var leverZ=cycleLever!=null?cycleLever:(drillLive?(-0.5+Math.sin(now*0.005)*0.18):-0.5);
        var ds=Math.max(0,Math.min(1,(leverZ+0.74)/0.48));
        // both hands on the lever knob: arms reach forward, pull back (lean) as the lever comes down
        rig.torso.rotation.x=0.18-ds*0.16; rig.torso.rotation.z=0.0;
        rig.lArmUpper.rotation.x=-1.05+ds*0.35; rig.lArmUpper.rotation.z=-0.08;
        rig.lArmLower.rotation.x=-0.35-ds*0.45;
        rig.rArmUpper.rotation.x=-1.0+ds*0.35; rig.rArmUpper.rotation.z=0.08;
        rig.rArmLower.rotation.x=-0.35-ds*0.45;
        rig.lLegUpper.rotation.x=0.18; rig.lLegLower.rotation.x=0.12; rig.rLegUpper.rotation.x=-0.22; rig.rLegLower.rotation.x=0.18;
      } else if(task==='winch'){
        var ds=((Math.sin(t*6.3)+1)*0.5)*taskAmp;
        rig.torso.rotation.x=0.08+taskAmp*0.04; rig.torso.rotation.z=(task==='winch'?-0.04:0.03);
        rig.lArmUpper.rotation.x=-0.28-ds*0.42; rig.rArmUpper.rotation.x=-0.34-ds*0.38;
        rig.lArmLower.rotation.x=-0.26-ds*0.25; rig.rArmLower.rotation.x=-0.26-ds*0.25;
      } else if(task==='sluice'){
        var ss=((Math.sin(t*5.8)+1)*0.5)*taskAmp;
        rig.torso.rotation.x=0.2;
        rig.lArmUpper.rotation.x=-0.55+ss*0.42; rig.lArmLower.rotation.x=-0.45+ss*0.2;
        rig.rArmUpper.rotation.x=-0.48+ss*0.35; rig.rArmLower.rotation.x=-0.28+ss*0.22;
      }
    }
    _setToolVisibility(rig,task);
  }
  function _bLocal(g,lx,lz){ var th=g.rotation.y; return {x:g.position.x+lx*Math.cos(th)+lz*Math.sin(th), z:g.position.z-lx*Math.sin(th)+lz*Math.cos(th), face:th}; }
  function _keeperSpot(kind){ var g=S.buildings&&S.buildings[kind], I=g&&g.userData.foot&&g.userData.foot.interior; return I?_bLocal(g,I.keeper.x,I.keeper.z):null; }
  function _frontOf(bx,bz,lx,lz){ var th=Math.atan2(-bx,-bz); return {x:bx+lx*Math.cos(th)+lz*Math.sin(th), z:bz-lx*Math.sin(th)+lz*Math.cos(th), face:th}; }
  function npcMesh(scene,x,z,o){ var THREE=S.THREE,g=new THREE.Group(); o=o||{};
    var kk=K();
    if(kk){
      var palK=_npcPalette(o.role||'town',o), hx=function(c){ return '#'+('000000'+(c>>>0).toString(16)).slice(-6); };
      var sk=kk.skeleton({coatColor:hx(palK.coat), hatColor:hx(palK.hat), longCoat:(o.role==='merchant'||o.role==='conductor'||o.role==='bank'), apron:o.apron?hx(o.apron):null,
        bandana:(o.role==='mine'||o.role==='drill')?'#8a2a22':null, eyeColor:(o.role==='bank'?0x7fe3ff:0xffa24a)});
      g.add(sk.group); var rigK=sk.rig;
      var toolsK={pickaxe:new THREE.Group(),hammer:new THREE.Group(),bucket:new THREE.Group(),lever:new THREE.Group()};
      toolsK.pickaxe.add(mesh(new THREE.CylinderGeometry(0.015,0.02,0.6,6),0x7b5632,0,-0.3,0)); var ph=mesh(new THREE.ConeGeometry(0.03,0.34,6),0x5b6168,0,-0.02,0); ph.rotation.z=Math.PI/2; toolsK.pickaxe.add(ph);
      toolsK.hammer.add(mesh(new THREE.CylinderGeometry(0.013,0.016,0.3,6),0x6f4a2a,0,-0.13,0)); toolsK.hammer.add(mesh(new THREE.BoxGeometry(0.1,0.045,0.045),0x6b727c,0,-0.28,0));   // grip at the hand, head at the end
      toolsK.bucket.add(mesh(new THREE.CylinderGeometry(0.1,0.08,0.16,12),0x646f7a,0,-0.16,0)); toolsK.bucket.add(mesh(new THREE.TorusGeometry(0.08,0.008,6,14),0xb7bdc4,0,-0.06,0));
      toolsK.lever.add(mesh(new THREE.CylinderGeometry(0.014,0.016,0.32,6),0x694628,0,-0.18,0));
      // long-handled shovel: gripped in the right hand, shaft runs forward-down to a steel blade
      toolsK.shovel=new THREE.Group();
      var shv=new THREE.Group(); shv.rotation.x=-0.55; toolsK.shovel.add(shv);
      shv.add(mesh(new THREE.CylinderGeometry(0.017,0.02,1.12,8),0x9a7040,0,-0.34,0));
      var dgrip=mesh(new THREE.TorusGeometry(0.05,0.011,6,12,Math.PI),0x7a5530,0,0.24,0); dgrip.rotation.z=Math.PI; shv.add(dgrip);
      shv.add(mesh(new THREE.CylinderGeometry(0.024,0.03,0.1,8),0x5f6368,0,-0.92,0));
      var bladeK=mesh(new THREE.SphereGeometry(0.16,12,6,0,Math.PI*2,0,Math.PI*0.35),0x6e7378,0,-1.06,0.02); bladeK.scale.set(1.35,1.6,0.5); bladeK.rotation.x=Math.PI; shv.add(bladeK);   // (2026-10-16) a proper spade-sized blade
      // (Ryan 2026-10-16) walking with a shovel: propped on the right shoulder like a real worker — D-grip in front of the
      // chest, shaft over the shoulder, a broad steel spade behind the back (it used to be held out in front like a spear)
      toolsK.shovelCarry=new THREE.Group(); toolsK.shovelCarry.position.set(0.15,0.57,0.02); toolsK.shovelCarry.rotation.set(0.42,0,-0.08);
      var cShaft=mesh(new THREE.CylinderGeometry(0.018,0.021,1.2,8),0x9a7040,0,0,-0.22); cShaft.rotation.x=Math.PI/2; toolsK.shovelCarry.add(cShaft);
      var cGrip=mesh(new THREE.TorusGeometry(0.055,0.012,6,12,Math.PI),0x7a5530,0,0,0.42); cGrip.rotation.y=Math.PI/2; toolsK.shovelCarry.add(cGrip);
      var cSock=mesh(new THREE.CylinderGeometry(0.026,0.034,0.12,8),0x5f6368,0,0,-0.86); cSock.rotation.x=Math.PI/2; toolsK.shovelCarry.add(cSock);
      var cBlade=mesh(new THREE.SphereGeometry(0.17,14,6,0,Math.PI*2,0,Math.PI*0.36),0x7a8086,0,0,-1.02); cBlade.scale.set(1.35,1.65,0.42); cBlade.rotation.x=-Math.PI/2; toolsK.shovelCarry.add(cBlade);
      if(rigK.torso) rigK.torso.add(toolsK.shovelCarry);
      rigK.rHand.add(toolsK.pickaxe); rigK.rHand.add(toolsK.hammer); rigK.lHand.add(toolsK.bucket); rigK.rHand.add(toolsK.lever); rigK.rHand.add(toolsK.shovel);
      Object.keys(toolsK).forEach(function(k){ toolsK[k].visible=false; });
      rigK.tools=toolsK; rigK.role=o.role||'town'; rigK.group=g; rigK.eyes=[]; rigK.flaps=[];
      sk.group.traverse(function(m){ if(m.userData&&m.userData.eye) rigK.eyes.push(m); if(m.userData&&m.userData.flap) rigK.flaps.push(m); });
      g.userData.rig=rigK;
      g.position.set(x,0,z); g.rotation.y=o.face||0; scene.add(g);
      if(o.name){ var lk=label(o.name); lk.position.set(x,2.35,z); scene.add(lk); }
      S.npcs.push({g:g,task:o.task||'idle',ph:Math.random()*6});
      return g;
    }
    var pal=_npcPalette(o.role||'town',o), outfit=pal.coat, pants=pal.pants, bone=0xd9d3c7, shadowBone=0xb8b0a3;
    var darkSocket=0x0d0b09; // deep black for eye sockets
    var hips=new THREE.Group(); hips.position.y=0.82; g.add(hips);
    hips.add(mesh(new THREE.BoxGeometry(0.18,0.1,0.12),shadowBone,0,0,0));
    hips.add(mesh(new THREE.CylinderGeometry(0.028,0.032,0.32,7),bone,0,0.18,0));
    var torso=new THREE.Group(); torso.position.y=0.34; hips.add(torso);
    torso.add(mesh(new THREE.CylinderGeometry(0.04,0.05,0.18,8),shadowBone,0,0.1,0));
    for(var rb=0;rb<4;rb++){
      var rib=mesh(new THREE.TorusGeometry(0.16-rb*0.018,0.018,5,10,Math.PI),bone,0,0.19-rb*0.06,0.05);
      rib.rotation.x=Math.PI/2; rib.rotation.z=Math.PI; torso.add(rib);
    }
    // No shirt — bare skeleton rib cage only. Add suspender straps as thin bones.
    torso.add(mesh(new THREE.BoxGeometry(0.26,0.06,0.05),outfit,0,0.02,0.12)); // belt/waistband only
    var neck=mesh(new THREE.CylinderGeometry(0.028,0.032,0.1,8),bone,0,0.39,0); torso.add(neck);
    // ── Enhanced skull ──────────────────────────────────────────────────────
    var head=new THREE.Group(); head.position.set(0,0.54,0); torso.add(head);
    // Cranium — slightly flattened at back, angular for skeletal look
    var cranium=new THREE.Mesh(new THREE.SphereGeometry(0.155,10,8),new THREE.MeshStandardMaterial({color:bone,roughness:0.85,flatShading:true}));
    cranium.scale.set(1,0.92,0.95); head.add(cranium);
    // Upper jaw / cheekbone structure
    head.add(mesh(new THREE.BoxGeometry(0.22,0.062,0.14),bone,0,-0.09,0.02));
    // Lower jaw — wider, protruding slightly for jawbone realism
    var lowerJaw=mesh(new THREE.BoxGeometry(0.19,0.055,0.12),shadowBone,0,-0.148,0.016);
    lowerJaw.rotation.x=0.08; head.add(lowerJaw);
    // Chin point
    head.add(mesh(new THREE.SphereGeometry(0.026,5,4),shadowBone,0,-0.168,0.04));
    // Eye sockets — dark recessed holes
    [[-0.058,0.028],[0.058,0.028]].forEach(function(e){
      // Socket rim (bone-colored ring around eye)
      var rimM=new THREE.Mesh(new THREE.TorusGeometry(0.032,0.009,5,8),new THREE.MeshStandardMaterial({color:shadowBone,roughness:1,flatShading:true}));
      rimM.position.set(e[0],-0.02,0.128); rimM.rotation.x=Math.PI/2; head.add(rimM);
      // Dark void inside socket
      head.add(mesh(new THREE.SphereGeometry(0.025,5,4),darkSocket,e[0],-0.02,0.132));
    });
    // Nasal cavity (two small dark nostrils, no nose bridge)
    head.add(mesh(new THREE.BoxGeometry(0.034,0.022,0.014),darkSocket,-0.014,-0.058,0.148));
    head.add(mesh(new THREE.BoxGeometry(0.034,0.022,0.014),darkSocket, 0.014,-0.058,0.148));
    // Teeth row — small bone-colored nubs along upper jaw
    for(var ti=0;ti<6;ti++){
      head.add(mesh(new THREE.BoxGeometry(0.022,0.026,0.016),bone,(ti-2.5)*0.024,-0.10,0.14));
    }
    // Top hat
    head.add(mesh(new THREE.CylinderGeometry(0.24,0.24,0.03,12),pal.hat,0,0.14,0));
    head.add(mesh(new THREE.CylinderGeometry(0.11,0.14,0.17,10),pal.hat,0,0.24,0));
    if(o.apron){ torso.add(mesh(new THREE.BoxGeometry(0.18,0.24,0.03),o.apron,0,0.06,0.13)); }
    function limb(side,isArm){
      var upperLen=isArm?0.32:0.38, lowerLen=isArm?0.28:0.34;
      var root=new THREE.Group(); root.position.set(isArm?side*0.2:side*0.11,isArm?0.18:-0.02,0); (isArm?torso:hips).add(root);
      root.add(mesh(new THREE.SphereGeometry(isArm?0.042:0.05,8,8),shadowBone,0,0,0));
      var upper=mesh(new THREE.CylinderGeometry(isArm?0.032:0.042,isArm?0.032:0.042,upperLen,6),bone,0,-upperLen*0.5,0); root.add(upper);
      var joint=new THREE.Group(); joint.position.set(0,-upperLen,0); root.add(joint);
      joint.add(mesh(new THREE.SphereGeometry(isArm?0.036:0.046,8,8),shadowBone,0,0,0));
      var lower=mesh(new THREE.CylinderGeometry(isArm?0.028:0.036,isArm?0.028:0.036,lowerLen,6),bone,0,-lowerLen*0.5,0); joint.add(lower);
      var end=mesh(new THREE.BoxGeometry(isArm?0.08:0.11,isArm?0.06:0.08,isArm?0.1:0.18),isArm?bone:pants,0,-lowerLen-(isArm?0.02:0.04),isArm?0.02:0.03); joint.add(end);
      return {root:root,upper:upper,joint:joint,lower:lower,end:end};
    }
    var lArm=limb(-1,true), rArm=limb(1,true), lLeg=limb(-1,false), rLeg=limb(1,false);
    var tools={
      pickaxe:new THREE.Group(),
      hammer:new THREE.Group(),
      bucket:new THREE.Group(),
      lever:new THREE.Group()
    };
    tools.pickaxe.add(mesh(new THREE.CylinderGeometry(0.015,0.02,0.52,6),0x7b5632,0,-0.28,0)); tools.pickaxe.add(mesh(new THREE.BoxGeometry(0.2,0.05,0.07),0x757d86,0,-0.01,0)); rArm.joint.add(tools.pickaxe);
    tools.hammer.add(mesh(new THREE.CylinderGeometry(0.015,0.02,0.34,6),0x6f4a2a,0,-0.2,0)); tools.hammer.add(mesh(new THREE.BoxGeometry(0.16,0.06,0.07),0x6b727c,0,-0.02,0)); rArm.joint.add(tools.hammer);
    tools.bucket.add(mesh(new THREE.CylinderGeometry(0.1,0.08,0.16,10),0x646f7a,0,-0.16,0)); tools.bucket.add(mesh(new THREE.TorusGeometry(0.08,0.01,6,14),0xb7bdc4,0,-0.06,0)); lArm.joint.add(tools.bucket);
    tools.lever.add(mesh(new THREE.CylinderGeometry(0.015,0.018,0.35,6),0x694628,0,-0.2,0)); tools.lever.add(mesh(new THREE.SphereGeometry(0.03,8,8),0x7d8590,0,-0.04,0)); rArm.joint.add(tools.lever);
    Object.keys(tools).forEach(function(k){ tools[k].rotation.z=0.06; tools[k].visible=false; });
    g.userData.rig={
      role:o.role||'town', hips:hips, torso:torso, head:head,
      lArmUpper:lArm.root, rArmUpper:rArm.root,
      lArmLower:lArm.joint, rArmLower:rArm.joint,
      lLegUpper:lLeg.root, rLegUpper:rLeg.root,
      lLegLower:lLeg.joint, rLegLower:rLeg.joint,
      tools:tools
    };
    g.position.set(x,0,z); g.rotation.y=o.face||0; scene.add(g);
    if(o.name){ var l=label(o.name); l.scale.set(2.6,0.65,1); l.position.set(x,2.45,z); scene.add(l); }
    S.npcs.push({g:g,task:o.task||'idle',ph:Math.random()*6});
    return g; }
  function _addNPCs(scene,half){
    var tx=half+3.4, tz=2.2;                                   // ore-buyer table beside the pit
    scene.add(mesh(new S.THREE.BoxGeometry(1.5,0.1,0.8),0x6b4a2a,tx,0.72,tz));
    [[-0.6,-0.3],[0.6,-0.3],[-0.6,0.3],[0.6,0.3]].forEach(function(c){ scene.add(mesh(new S.THREE.BoxGeometry(0.08,0.7,0.08),0x4a3421,tx+c[0],0.35,tz+c[1])); });
    for(var i=0;i<3;i++) scene.add(mesh(new S.THREE.DodecahedronGeometry(0.12,0),0x6a5844,tx-0.4+i*0.4,0.83,tz));
    npcMesh(scene,tx,tz-1.2,{name:'💰 Ore Buyer',role:'merchant',task:'idle',face:Math.PI});
    var _sk=_keeperSpot('store')||_frontOf(-(half+9),2,0.9,4.9);
    var _skg=npcMesh(scene,_sk.x,_sk.z,{name:'🛒 Storekeeper',role:'storekeeper',apron:0x8a2a2a,task:'idle',face:_sk.face}); if(_keeperSpot('store')) _skg.position.y=0.26;   // standing on the shop floor
    var _tl=_keeperSpot('bank')||{x:1.2,z:-(half+8.4),face:0};
    var _tlg=npcMesh(scene,_tl.x,_tl.z,{name:'🏦 Teller',role:'bank',task:'idle',face:_tl.face}); if(_keeperSpot('bank')) _tlg.position.y=0.26;
    var _mk=_keeperSpot('merchant');
    if(_mk){ var _mkg=npcMesh(scene,_mk.x,_mk.z,{name:'💰 Merchant',role:'storekeeper',apron:0x3a2a1a,task:'idle',face:_mk.face}); _mkg.position.y=0.26; }
    npcMesh(scene,-(half+1.6),-(half+10.6),{name:'🚂 Conductor',role:'conductor',task:'idle',face:0.4});
  }
  function portalMesh(scene,x,z){ var THREE=S.THREE,g=new THREE.Group();
    var wood=new THREE.MeshStandardMaterial({map:_woodTex('#6a4a26'),roughness:1});
    // Timber-framed mine entrance arch
    [[-1.1,0],[1.1,0]].forEach(function(c){ var post=new THREE.Mesh(new THREE.BoxGeometry(0.3,2.6,0.3),wood); post.position.set(c[0],1.3,0); post.castShadow=true; g.add(post); });
    var lintel=new THREE.Mesh(new THREE.BoxGeometry(2.9,0.34,0.4),wood); lintel.position.y=2.7; lintel.castShadow=true; g.add(lintel);
    // Dark tunnel interior
    g.add(mesh(new THREE.BoxGeometry(2.2,2.4,0.4),0x0a0705,0,1.2,-0.25));
    // Blocked planks — shown when locked, hidden when unlocked
    var plankGrp=new THREE.Group();
    var pw=new THREE.MeshStandardMaterial({map:_woodTex('#7a5430'),roughness:1});
    [0.45,0.85,1.25,1.65,2.05].forEach(function(y){
      var pl=new THREE.Mesh(new THREE.BoxGeometry(2.1,0.22,0.18),pw); pl.position.set(0,y,0.06); pl.castShadow=true; plankGrp.add(pl); });
    // Diagonal brace boards — classic X across the entrance
    [[-0.7,1.2,0.48],[ 0.7,1.2,-0.48]].forEach(function(cfg2){
      var d=new THREE.Mesh(new THREE.BoxGeometry(0.14,2.5,0.14),pw); d.position.set(0,1.2,0.06); d.rotation.z=cfg2[2]; plankGrp.add(d); });
    plankGrp.visible=!S.unlockedRock;
    g.add(plankGrp); S.portalPlanks=plankGrp; g.userData.planks=plankGrp;
    // Rocky mountain backdrop — pushed back so the arch entrance is clearly visible
    var mtnMat=new THREE.MeshStandardMaterial({color:0x8a7a66,roughness:1,flatShading:true});
    var hill=new THREE.Mesh(_jitterGeo(new THREE.SphereGeometry(4.5,9,7,0,Math.PI*2,0,Math.PI/2),0.5),mtnMat);
    hill.position.set(0,0,-6.0); hill.scale.y=0.9; g.add(hill);
    var peak=new THREE.Mesh(_jitterGeo(new THREE.ConeGeometry(7,13,8),0.8),mtnMat); peak.position.set(0,4.5,-10.5); g.add(peak);
    var peak2=new THREE.Mesh(_jitterGeo(new THREE.ConeGeometry(4.5,8,7),0.6),mtnMat); peak2.position.set(5,3,-9.0); g.add(peak2);
    // Decorative ropes tied from each post down to ground stakes near the entrance
    var ropeMat2=new THREE.MeshStandardMaterial({color:0x8a6a3a,roughness:1});
    [[-1.1,0.85],[1.1,0.85]].forEach(function(pc){
      // post anchor point (top of post at chest height)
      var ax=pc[0], ay=pc[1];
      // stake in ground about 1.5 units outward from post, at ground level
      var sx=pc[0]<0?-2.4:2.4, sy=0.08;
      var segRope=12;
      for(var ri3=0;ri3<segRope;ri3++){
        var t0=ri3/segRope, t1=(ri3+1)/segRope;
        // catenary droop: parabola lowest at t=0.5
        var cy0=ay+(sy-ay)*t0-Math.sin(t0*Math.PI)*0.55;
        var cy1=ay+(sy-ay)*t1-Math.sin(t1*Math.PI)*0.55;
        var rx0=ax+(sx-ax)*t0, rx1=ax+(sx-ax)*t1;
        var mx2=(rx0+rx1)/2, my2=(cy0+cy1)/2;
        var segLen2=Math.hypot(rx1-rx0,cy1-cy0,0);
        if(segLen2<0.01) continue;
        var rs=new THREE.Mesh(new THREE.CylinderGeometry(0.018,0.018,segLen2,5),ropeMat2);
        rs.position.set(mx2,my2,0.28);
        rs.lookAt(rx1,cy1,0.28); rs.rotateX(Math.PI/2);
        g.add(rs);
      }
    });
    var lever=new THREE.Group();
    lever.add(mesh(new THREE.CylinderGeometry(0.022,0.028,0.55,8),0x704d2b,0,0.26,0));
    lever.add(mesh(new THREE.SphereGeometry(0.045,8,8),0x8e939a,0,0.5,0));
    lever.position.set(1.25,0.55,0.45); lever.rotation.z=-0.5; g.add(lever); S.winchLever=lever;
    g.position.set(x,0,z); g.rotation.y=Math.atan2(-x,-z); scene.add(g);
    var l=label(S.unlockedRock?'⛰️ ROCK MINE':'🪵 ROCK MINE — boarded up'); l.position.set(x,3.6,z); scene.add(l); S._portalLabel=l;
    g.userData={kind:'portal', planks:plankGrp, solids:PORTAL_SOLIDS}; return g; }
  /* Crystal Cavern (Gem Mine) entrance — placed beside the rock mine entrance.
     Features a stone arch with crystal formations and purple glow. */
  function gemPortalMesh(scene,x,z){ var THREE=S.THREE,g=new THREE.Group();
    var crystalColors=[0x9b30d4,0x2255cc,0x00c04a,0xd91040,0x6ab04c,0xffd060];
    var cMat=function(col){ return new THREE.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:0.7,roughness:0.12,metalness:0.4,transparent:true,opacity:0.9}); };
    // Stone arch posts — dark crystalline rock
    var stoneMat=new THREE.MeshStandardMaterial({color:0x2a1250,roughness:0.8,metalness:0.35,flatShading:true});
    [[-1.1,0],[1.1,0]].forEach(function(c){ var post=new THREE.Mesh(_jitterGeo(new THREE.BoxGeometry(0.32,2.7,0.32),0.08),stoneMat); post.position.set(c[0],1.35,0); post.castShadow=true; g.add(post); });
    // Crystal-veined lintel across top
    var lintelMat=new THREE.MeshStandardMaterial({color:0x3a0e70,emissive:0x6a20a0,emissiveIntensity:0.5,roughness:0.4,metalness:0.5,flatShading:true});
    var lintel=new THREE.Mesh(_jitterGeo(new THREE.BoxGeometry(3.0,0.38,0.42),0.1),lintelMat); lintel.position.y=2.75; lintel.castShadow=true; g.add(lintel);
    // Dark purple tunnel interior glow
    g.add(mesh(new THREE.BoxGeometry(2.2,2.4,0.4),0x0a0418,0,1.2,-0.25));
    // Crystal formations flanking each post and above the arch
    var crystalDefs=[
      // left cluster
      {x:-1.7,y:0.5,z:0.1,h:1.1,r:0.13,col:0x9b30d4,rx:0.2,rz:0.3},
      {x:-2.1,y:0.2,z:0.3,h:0.7,r:0.09,col:0x2255cc,rx:-0.1,rz:-0.2},
      {x:-1.5,y:1.1,z:-0.1,h:0.9,r:0.11,col:0x6ab04c,rx:0.3,rz:-0.15},
      {x:-2.3,y:0.8,z:-0.2,h:1.3,r:0.15,col:0x9b30d4,rx:-0.2,rz:0.4},
      {x:-1.9,y:1.6,z:0.15,h:0.6,r:0.08,col:0xd91040,rx:0.1,rz:0.5},
      // right cluster
      {x:1.7,y:0.5,z:0.1,h:1.1,r:0.13,col:0x2255cc,rx:0.2,rz:-0.3},
      {x:2.1,y:0.2,z:0.3,h:0.7,r:0.09,col:0x9b30d4,rx:-0.1,rz:0.2},
      {x:1.5,y:1.1,z:-0.1,h:0.9,r:0.11,col:0xd91040,rx:0.3,rz:0.15},
      {x:2.3,y:0.8,z:-0.2,h:1.3,r:0.15,col:0x6ab04c,rx:-0.2,rz:-0.4},
      {x:1.9,y:1.6,z:0.15,h:0.6,r:0.08,col:0x9b30d4,rx:0.1,rz:-0.5},
      // crown crystals above arch
      {x:-0.5,y:3.3,z:0.0,h:1.0,r:0.12,col:0x9b30d4,rx:0.0,rz:-0.3},
      {x:0.0,y:3.7,z:0.0,h:1.4,r:0.16,col:0x2255cc,rx:0.0,rz:0.0},
      {x:0.5,y:3.3,z:0.0,h:1.0,r:0.12,col:0x9b30d4,rx:0.0,rz:0.3},
      {x:-1.0,y:3.0,z:0.1,h:0.7,r:0.09,col:0x6ab04c,rx:0.1,rz:-0.5},
      {x:1.0,y:3.0,z:0.1,h:0.7,r:0.09,col:0xd91040,rx:0.1,rz:0.5}
    ];
    crystalDefs.forEach(function(cd){
      var cm=new THREE.Mesh(new THREE.ConeGeometry(cd.r,cd.h,6),cMat(cd.col));
      cm.position.set(cd.x,cd.y,cd.z); cm.rotation.x=cd.rx; cm.rotation.z=cd.rz; cm.castShadow=true; g.add(cm);
    });
    // Rocky backdrop tinted purple
    var mtnMat=new THREE.MeshStandardMaterial({color:0x1a0e38,roughness:1,flatShading:true});
    var hill=new THREE.Mesh(_jitterGeo(new THREE.SphereGeometry(4.5,9,7,0,Math.PI*2,0,Math.PI/2),0.5),mtnMat);
    hill.position.set(0,0,-6.0); hill.scale.y=0.9; g.add(hill);
    var peak=new THREE.Mesh(_jitterGeo(new THREE.ConeGeometry(7,13,8),0.8),mtnMat); peak.position.set(0,4.5,-10.5); g.add(peak);
    var peak2=new THREE.Mesh(_jitterGeo(new THREE.ConeGeometry(4.5,8,7),0.6),mtnMat); peak2.position.set(5,3,-9.0); g.add(peak2);
    // Ambient purple point light at the entrance
    var pl=new THREE.PointLight(0x9b30d4,1.8,12); pl.position.set(0,2.2,0.5); g.add(pl);
    // Ground crystal scatter in front of entrance
    [{ox:-0.8,oz:1.2,h:0.5,r:0.08,col:0x9b30d4},{ox:0.6,oz:1.5,h:0.4,r:0.07,col:0x2255cc},
     {ox:-0.3,oz:1.8,h:0.6,r:0.09,col:0x6ab04c},{ox:1.0,oz:1.3,h:0.35,r:0.06,col:0xd91040},
     {ox:-1.2,oz:1.6,h:0.45,r:0.07,col:0x9b30d4}].forEach(function(cd){
      var cm=new THREE.Mesh(new THREE.ConeGeometry(cd.r,cd.h,5),cMat(cd.col));
      cm.position.set(cd.ox,cd.h/2,cd.oz); cm.rotation.x=-(Math.random()*0.3+0.05); cm.castShadow=true; g.add(cm);
    });
    // Boards across the entrance until the player is a member
    var gPlanks=new THREE.Group(), gpw=new THREE.MeshStandardMaterial({map:_woodTex('#6e4c2c'),roughness:1});
    [0.45,0.85,1.25,1.65,2.05].forEach(function(y,i){ var pl=new THREE.Mesh(new THREE.BoxGeometry(2.1,0.22,0.18),gpw); pl.position.set(0,y,0.08); pl.rotation.z=(i%2?1:-1)*0.03; pl.castShadow=true; gPlanks.add(pl); });
    [[-0.7,1.2,0.48],[0.7,1.2,-0.48]].forEach(function(c2){ var d=new THREE.Mesh(new THREE.BoxGeometry(0.14,2.5,0.14),gpw); d.position.set(0,1.2,0.08); d.rotation.z=c2[2]; gPlanks.add(d); });
    var sgnC=document.createElement('canvas'); sgnC.width=256; sgnC.height=96; var sx=sgnC.getContext('2d'); sx.fillStyle='#caa46a'; sx.fillRect(0,0,256,96); sx.strokeStyle='#4a2e14'; sx.lineWidth=6; sx.strokeRect(3,3,250,90); sx.fillStyle='#3a1e0a'; sx.font='bold 30px Georgia'; sx.textAlign='center'; sx.fillText('MEMBERS',128,42); sx.fillText('ONLY',128,78);
    var sgn=new THREE.Mesh(new THREE.PlaneGeometry(0.9,0.34),new THREE.MeshStandardMaterial({map:_tex(sgnC),roughness:0.9})); sgn.position.set(0,1.45,0.19); sgn.rotation.z=0.06; gPlanks.add(sgn);
    g.add(gPlanks); S.gemPlanks=gPlanks;
    g.position.set(x,0,z); g.rotation.y=Math.atan2(-x,-z); scene.add(g);
    var l=label('💎 CRYSTAL CAVERN'); l.position.set(x,4.2,z); scene.add(l); S._gemLabel=l;
    g.userData={kind:'gemportal', planks:gPlanks, solids:PORTAL_SOLIDS}; return g; }
  /* Gem Bot Factory portal — a futuristic tunnel beside the mine entrances. Walk in to teleport to your
     3D print farm & Gem Bot hall; a red force field closes it until the factory is unlocked. */
  var FAC_SOLIDS=[[-1.85,0.15,0.4],[1.85,0.15,0.4],[0,-5.6,4.4],[-2.6,-2,1.3],[2.6,-2,1.3]];
  function factoryPortalMesh(scene,x,z){ var THREE=S.THREE,g=new THREE.Group();
    var shell=new THREE.MeshStandardMaterial({color:0x1b2332,metalness:0.85,roughness:0.32,side:THREE.DoubleSide});
    var frameM=new THREE.MeshStandardMaterial({color:0x8a96a8,metalness:0.9,roughness:0.25});
    var glowM=new THREE.MeshBasicMaterial({color:0x19c6ff}), glowM2=new THREE.MeshBasicMaterial({color:0x7cf3ff});
    var tube=new THREE.Mesh(new THREE.CylinderGeometry(1.6,1.6,7,28,1,true,Math.PI/2,Math.PI),shell); tube.rotation.x=Math.PI/2; tube.position.set(0,0,-3.5); g.add(tube);
    var rings=[]; [0,-1.4,-2.8,-4.2,-5.6].forEach(function(rz,i){ var r=new THREE.Mesh(new THREE.TorusGeometry(i?1.55:1.72,i?0.05:0.16,8,40,Math.PI),i?glowM.clone():frameM); r.position.set(0,0,rz); g.add(r); if(i) rings.push(r); });
    var fr=new THREE.Mesh(new THREE.TorusGeometry(1.62,0.04,6,40,Math.PI),glowM2); fr.position.set(0,0,0.12); g.add(fr);
    var floor=new THREE.Mesh(new THREE.BoxGeometry(3.0,0.06,7),new THREE.MeshStandardMaterial({color:0x10151f,metalness:0.6,roughness:0.4})); floor.position.set(0,0.03,-3.5); g.add(floor);
    [-1.05,1.05].forEach(function(lx){ var st=new THREE.Mesh(new THREE.BoxGeometry(0.06,0.02,7),glowM); st.position.set(lx,0.07,-3.5); g.add(st); });
    var core=new THREE.Mesh(new THREE.CircleGeometry(1.5,40,0,Math.PI),new THREE.MeshBasicMaterial({color:0x2fd8ff,transparent:true,opacity:0.55,side:THREE.DoubleSide})); core.position.set(0,0,-6.9); g.add(core);
    [[-1.95,1.3],[1.95,1.3]].forEach(function(c){ var post=new THREE.Mesh(new THREE.BoxGeometry(0.34,2.6,0.4),frameM); post.position.set(c[0],c[1],0.1); g.add(post); var led=new THREE.Mesh(new THREE.BoxGeometry(0.06,2.2,0.06),glowM); led.position.set(c[0]*0.93,1.3,0.32); g.add(led); });
    var sc=document.createElement('canvas'); sc.width=512; sc.height=96; var sx=sc.getContext('2d'); sx.fillStyle='rgba(4,16,32,.92)'; sx.fillRect(0,0,512,96); sx.strokeStyle='#19c6ff'; sx.lineWidth=5; sx.strokeRect(3,3,506,90); sx.fillStyle='#8fe9ff'; sx.font='bold 40px system-ui'; sx.textAlign='center'; sx.textBaseline='middle'; sx.fillText('GEM BOT FACTORY',256,50);
    var sign=new THREE.Mesh(new THREE.PlaneGeometry(2.8,0.52),new THREE.MeshBasicMaterial({map:_tex(sc),transparent:true})); sign.position.set(0,2.15,0.25); g.add(sign);
    var mtn=new THREE.MeshStandardMaterial({color:0x2b3442,roughness:1,flatShading:true});
    var hill=new THREE.Mesh(_jitterGeo(new THREE.SphereGeometry(4.6,9,7,0,Math.PI*2,0,Math.PI/2),0.45),mtn); hill.position.set(0,0,-5.2); hill.scale.y=0.75; g.add(hill);
    // force field until the factory is unlocked (blocks the doorway like the mine planks)
    var ff=new THREE.Group(); var ffm=new THREE.Mesh(new THREE.CircleGeometry(1.58,40,0,Math.PI),new THREE.MeshBasicMaterial({color:0xff3050,transparent:true,opacity:0.35,side:THREE.DoubleSide})); ffm.position.z=0.15; ff.add(ffm);
    for(var hb=0;hb<5;hb++){ var bar=new THREE.Mesh(new THREE.BoxGeometry(2.9-hb*0.35,0.04,0.02),new THREE.MeshBasicMaterial({color:0xff6070})); bar.position.set(0,0.3+hb*0.28,0.17); ff.add(bar); }
    g.add(ff); S.factoryField=ff;
    var pl=new THREE.PointLight(0x19c6ff,1.6,12); pl.position.set(0,1.6,0.6); g.add(pl);
    g.position.set(x,0,z); g.rotation.y=Math.atan2(-x,-z); scene.add(g);
    var l=label('🏭 GEM BOT FACTORY'); l.position.set(x,3.6,z); scene.add(l); S._facLabel=l;
    var merlin=null; if(global.TMFactory3D&&global.TMFactory3D.buildMerlin){ try{ merlin=global.TMFactory3D.buildMerlin(THREE); merlin.position.set(2.9,0,1.5); merlin.rotation.y=-1.05; merlin.scale.setScalar(0.92); g.add(merlin); }catch(e){ merlin=null; } }   // Merlin stands beside the entrance, turned toward the tunnel to welcome you in
    g.userData={kind:'factoryportal', planks:ff, solids:FAC_SOLIDS, rings:rings, core:core, merlin:merlin}; return g; }
  function _refreshFactoryPortal(){
    if(!S||!S.buildings||!S.buildings.factoryportal) return;
    var open=!!S.factoryUnlocked; if(S.factoryField) S.factoryField.visible=!open;
    if(S._facLabel){ S.scene.remove(S._facLabel); } var l=label(open?'🏭 GEM BOT FACTORY':'🔒 GEM BOT FACTORY — locked'); var g=S.buildings.factoryportal; l.position.set(g.position.x,3.6,g.position.z); S.scene.add(l); S._facLabel=l;
  }
  function _checkFactory(){
    try{ var api=global.cfgGame&&global.cfgGame._api, pl=global.cfgGame&&global.cfgGame.getPlayer&&global.cfgGame.getPlayer(); if(!api||!pl) return;
      api.get('/factory/state?userId='+encodeURIComponent(pl.userId)).then(function(f){ if(!S) return; S.factoryUnlocked=!!(f&&f.unlocked); _refreshFactoryPortal(); }).catch(function(){}); }catch(e){}
  }
  function enterFactory(){
    if(!S||S._enteringFac) return; S._enteringFac=true;
    var fx=document.createElement('div'); fx.style.cssText='position:fixed;inset:0;z-index:100650;pointer-events:none;background:radial-gradient(circle,rgba(150,240,255,.95),rgba(25,198,255,.6) 40%,rgba(0,10,30,.95));opacity:0;transition:opacity .45s';
    document.body.appendChild(fx); requestAnimationFrame(function(){ fx.style.opacity='1'; });
    setTimeout(function(){ global.__tmFactoryOpen=true; if(global.TMFactory3D) global.TMFactory3D.open({ onClose:function(){ global.__tmFactoryOpen=false; if(S){ S._enteringFac=false; var g=S.buildings.factoryportal; if(g){ var a=g.rotation.y; S.miner.position.x=g.position.x+Math.sin(a)*3.2; S.miner.position.z=g.position.z+Math.cos(a)*3.2; } } } }); fx.style.opacity='0'; setTimeout(function(){ fx.remove(); },600); },500);
  }
  /* Rock mine: build per-cell corridor tunnel walls at the current tier boundary.
     Passable cells are drawn open; non-passable cells (or beyond-tier cells) get solid rock face walls.
     Also builds ceiling panels and support timber beams for a tunnel feel. */
  // ── Crystal Cavern maze walls ────────────────────────────────────────────────
  // Same corridor grid as the rock mine (uses _passableCells(3) for all tiers
  // open from the start). Crystal formations — spires, hanging stalactites,
  // floor clusters — grow from every wall face and ceiling panel.
  function _buildGemTierWalls(scene,GRID,CELL,half){
    var THREE=S.THREE;
    S.gemWalls=S.gemWalls||[];
    S.gemWalls.forEach(function(w){ scene.remove(w); }); S.gemWalls=[];
    S.crystalLights=[]; // reset pulsing-light list for the animation loop
    var passable=_passableCells(3); // gem mine fully open
    var wallH=3.2, wallT=0.45;
    var crystalColors=[0x9b30d4,0x2255cc,0x00c04a,0xd91040,0xffd060,0x6ab04c,0xcc44ff,0x44aaff,0xff44aa,0x00ffcc,0xff8800];
    var cIdx=0;
    function cMat(col,op){ return new THREE.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:0.60,roughness:0.10,metalness:0.32,transparent:true,opacity:op||0.86}); }
    var baseMat=new THREE.MeshStandardMaterial({color:0x120820,roughness:0.85,metalness:0.30,flatShading:true});
    var ceilMat=new THREE.MeshStandardMaterial({color:0x0c0516,roughness:0.90,metalness:0.22,flatShading:true});
    function cellCenter(gx,gz){ return _tunnelCellCenter(gx,gz,CELL,half); }
    function addGemWall(cx,cz,w,h,d){
      // Dark crystal rock base for the wall face
      var base=new THREE.Mesh(_jitterGeo(new THREE.BoxGeometry(w,h,d),0.22),baseMat);
      base.position.set(cx,h/2,cz); base.castShadow=base.receiveShadow=true; scene.add(base); S.gemWalls.push(base);
      // Crystal spires growing out of the face
      var nc=2+Math.floor(Math.random()*3), col=crystalColors[(cIdx++)%crystalColors.length], cm=cMat(col);
      for(var ci=0;ci<nc;ci++){
        var ch=0.3+Math.random()*0.8, cr=0.045+Math.random()*0.07;
        var spire=new THREE.Mesh(new THREE.ConeGeometry(cr,ch,5),cm);
        spire.position.set(cx+(Math.random()-0.5)*w*0.65, h*0.2+Math.random()*h*0.6, cz+(Math.random()-0.5)*d*0.65);
        // Tilt outward from the wall surface
        spire.rotation.z=(w>d?1:-1)*(Math.PI/2+(Math.random()-0.5)*0.5);
        spire.rotation.y=Math.random()*Math.PI*2;
        scene.add(spire); S.gemWalls.push(spire);
      }
      // Small gem lump at top for extra sparkle
      var tc=crystalColors[(cIdx)%crystalColors.length];
      var tl=new THREE.Mesh(new THREE.DodecahedronGeometry(0.10+Math.random()*0.12,0),cMat(tc,0.78));
      tl.position.set(cx+(Math.random()-0.5)*w*0.5, h+Math.random()*0.12, cz+(Math.random()-0.5)*d*0.5); scene.add(tl); S.gemWalls.push(tl);
    }
    function addGemCeiling(cc){
      var ceil=new THREE.Mesh(new THREE.BoxGeometry(CELL-0.05,0.22,CELL-0.05),ceilMat);
      ceil.position.set(cc.x,wallH-0.1,cc.z); ceil.receiveShadow=true; scene.add(ceil); S.gemWalls.push(ceil);
      // Hanging stalactite crystals (point down)
      var nh=1+Math.floor(Math.random()*3), hcol=crystalColors[(cIdx++)%crystalColors.length], hcm=cMat(hcol,0.82);
      for(var hi=0;hi<nh;hi++){
        var hh=0.28+Math.random()*0.65, hr=0.04+Math.random()*0.06;
        var hang=new THREE.Mesh(new THREE.ConeGeometry(hr,hh,5),hcm);
        hang.rotation.z=Math.PI; // point downward
        hang.position.set(cc.x+(Math.random()-0.5)*CELL*0.55, wallH-hh/2-0.22, cc.z+(Math.random()-0.5)*CELL*0.55);
        scene.add(hang); S.gemWalls.push(hang);
      }
      // Floor crystal cluster in ~half the cells
      if(Math.random()<0.5){
        var fcol=crystalColors[(cIdx++)%crystalColors.length], fcm=cMat(fcol,0.88);
        for(var fi2=0;fi2<3;fi2++){
          var fh=0.12+Math.random()*0.38, fr=0.035+Math.random()*0.05;
          var fs=new THREE.Mesh(new THREE.ConeGeometry(fr,fh,5),fcm);
          fs.position.set(cc.x+(Math.random()-0.5)*CELL*0.45, fh/2, cc.z+(Math.random()-0.5)*CELL*0.45);
          fs.rotation.y=Math.random()*Math.PI*2; scene.add(fs); S.gemWalls.push(fs);
        }
      }
    }
    for(var gx=0;gx<GRID;gx++) for(var gz=0;gz<GRID;gz++){
      var cc=cellCenter(gx,gz), me=!!passable[gx+'_'+gz], n=_rockPassableNeighbors(passable,gx,gz);
      if(me&&!n.w) addGemWall(cc.x-CELL/2, cc.z, wallT, wallH, CELL+wallT*2);
      if(!me&&n.w) addGemWall(cc.x-CELL/2, cc.z, wallT, wallH, CELL+wallT*2);
      if(me&&!n.e) addGemWall(cc.x+CELL/2, cc.z, wallT, wallH, CELL+wallT*2);
      if(!me&&n.e) addGemWall(cc.x+CELL/2, cc.z, wallT, wallH, CELL+wallT*2);
      if(me&&!n.n) addGemWall(cc.x, cc.z-CELL/2, CELL+wallT*2, wallH, wallT);
      if(!me&&n.n) addGemWall(cc.x, cc.z-CELL/2, CELL+wallT*2, wallH, wallT);
      if(me&&!n.s) addGemWall(cc.x, cc.z+CELL/2, CELL+wallT*2, wallH, wallT);
      if(!me&&n.s) addGemWall(cc.x, cc.z+CELL/2, CELL+wallT*2, wallH, wallT);
      if(me){
        addGemCeiling(cc);
        // Pulsing crystal light in every 4th passable cell
        if((gx*3+gz*5)%4===0){
          var lCol=crystalColors[(gx+gz*2)%crystalColors.length];
          var pl=new THREE.PointLight(lCol,1.1,7); pl.position.set(cc.x,1.4,cc.z);
          scene.add(pl); S.gemWalls.push(pl);
          S.crystalLights.push({light:pl,base:1.1,phase:(gx*0.5+gz*0.37)%(Math.PI*2),speed:0.005+gz*0.0004});
        }
      }
    }
  }
  // ── Crystal Cavern water features ────────────────────────────────────────────
  // Water pools (reflective glowing discs) and animated drip particles that fall
  // from the ceiling — the player walks right through the shallow pools.
  function _buildGemWater(scene,passable,CELL,half){
    var THREE=S.THREE;
    S.waterPools=[]; S.waterDrips=null;
    var poolCols=[0x1a55cc,0x22aaaa,0x8833cc,0x1a44ff,0x55aacc];
    var pki=0, passKeys=Object.keys(passable);
    // Pools: translucent emissive circle on floor in ~every 3rd passable cell
    passKeys.forEach(function(key,ki){
      if(ki%3!==0) return;
      var pr=key.split('_'), cc=_tunnelCellCenter(+pr[0],+pr[1],CELL,half);
      var col=poolCols[(pki++)%poolCols.length];
      var pmat=new THREE.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:0.40,roughness:0.04,metalness:0.65,transparent:true,opacity:0.50});
      var radius=0.18+Math.random()*0.30;
      var pool=new THREE.Mesh(new THREE.CircleGeometry(radius,16),pmat);
      pool.rotation.x=-Math.PI/2; pool.position.set(cc.x+(Math.random()-0.5)*0.35, 0.01, cc.z+(Math.random()-0.5)*0.35);
      scene.add(pool);
      S.waterPools.push({mat:pmat, phase:Math.random()*Math.PI*2, speed:0.0028+Math.random()*0.0022});
    });
    // Drip particle system: N points falling from ceiling height, reset on landing
    var N=100, pos=new Float32Array(N*3), vel=new Float32Array(N), y0=new Float32Array(N);
    var dpx=new Float32Array(N), dpz=new Float32Array(N);
    for(var di=0;di<N;di++){
      var ki2=Math.floor(Math.random()*passKeys.length), pr2=passKeys[ki2].split('_');
      var cc2=_tunnelCellCenter(+pr2[0],+pr2[1],CELL,half);
      dpx[di]=cc2.x+(Math.random()-0.5)*CELL*0.62; dpz[di]=cc2.z+(Math.random()-0.5)*CELL*0.62;
      y0[di]=2.85+Math.random()*0.2;
      pos[di*3]=dpx[di]; pos[di*3+1]=y0[di]-Math.random()*y0[di]; pos[di*3+2]=dpz[di];
      vel[di]=0.4+Math.random()*1.1;
    }
    var dGeo=new THREE.BufferGeometry(); dGeo.setAttribute('position',new THREE.BufferAttribute(pos,3));
    var dMat=new THREE.PointsMaterial({color:0x55ccff,size:0.045,transparent:true,opacity:0.70,depthWrite:false,blending:THREE.AdditiveBlending});
    var pts=new THREE.Points(dGeo,dMat); scene.add(pts);
    S.waterDrips={pts:pts,pos:pos,vel:vel,y0:y0,x:dpx,z:dpz,N:N};
  }
  function _buildRockTierWalls(scene,GRID,CELL,half){
    var THREE=S.THREE;
    S.rockWalls=S.rockWalls||[];
    S.rockWalls.forEach(function(w){ scene.remove(w); }); S.rockWalls=[];
    S.rockWallTargets=[];
    var wallH=3.0, wallT=0.45;
    // Rock texture on all surfaces — the key to looking like cave-experience.html
    var rTex=_rockTex('#2a2318',['#4a3f32','#5a5048','#3a3028','#6a5a48']); rTex.repeat.set(2.5,2);
    var wallMat=new THREE.MeshStandardMaterial({map:rTex,bumpMap:rTex,bumpScale:0.38,color:0x3a3028,roughness:1,metalness:0.04});
    var cTex=_rockTex('#1a1610',['#2a2318','#3a3028','#221e14','#4a3f32']); cTex.repeat.set(2,2);
    var ceilMat=new THREE.MeshStandardMaterial({map:cTex,bumpMap:cTex,bumpScale:0.26,color:0x221e14,roughness:1,metalness:0.02});
    var timberMat=new THREE.MeshStandardMaterial({color:0x5f3d1a,roughness:1});
    var passable=_activeRockPassable();
    var fullMaze=_passableCells(3);
    function cellCenter(gx,gz){ return _tunnelCellCenter(gx,gz,CELL,half); }
    function addFace(cx,cy,cz,w,h,d,wallTarget){
      // Jittered rock panel — looks like hacked-out cave rock, not drywall
      var m=new THREE.Mesh(_jitterGeo(new THREE.BoxGeometry(w,h,d),0.22),wallMat);
      if(wallTarget) m.userData.rockWallTarget=wallTarget;
      m.position.set(cx,cy,cz); m.castShadow=m.receiveShadow=true; scene.add(m); S.rockWalls.push(m);
      if(wallTarget) S.rockWallTargets.push(m);
      // Organic rock lumps along the top edge (stalactite-like overhang)
      var nb=1+Math.floor(Math.random()*3);
      for(var bi=0;bi<nb;bi++){
        var bsz=0.13+Math.random()*0.21;
        var bl=new THREE.Mesh(new THREE.DodecahedronGeometry(bsz,0),wallMat);
        bl.position.set(cx+(Math.random()-0.5)*w*0.65, cy+h*0.5+Math.random()*0.14, cz+(Math.random()-0.5)*d*0.65);
        bl.rotation.set(Math.random()*Math.PI*2,Math.random()*Math.PI*2,Math.random()*Math.PI*2);
        bl.castShadow=true; scene.add(bl); S.rockWalls.push(bl);
      }
    }
    function addSupportFrame(cc,rot,isJunction){
      var frame=new THREE.Group(), postH=wallH-0.18, span=CELL*(isJunction?0.86:0.78), postW=isJunction?0.13:0.11;
      [-span*0.5, span*0.5].forEach(function(off){
        var post=new THREE.Mesh(new THREE.BoxGeometry(postW,postH,postW),timberMat);
        post.position.set(off,postH*0.5,0); post.castShadow=true; frame.add(post);
      });
      var cap=new THREE.Mesh(new THREE.BoxGeometry(span+0.28,0.16,0.18),timberMat);
      cap.position.set(0,wallH-0.2,0); cap.castShadow=true; frame.add(cap);
      if(isJunction){
        var sill=new THREE.Mesh(new THREE.BoxGeometry(span+0.18,0.12,0.12),timberMat);
        sill.position.set(0,postH*0.38,0); sill.castShadow=true; frame.add(sill);
      }
      frame.position.set(cc.x,0,cc.z); frame.rotation.y=rot||0; scene.add(frame); S.rockWalls.push(frame);
    }
    Object.keys(passable).forEach(function(key){
      var pr=key.split('_'), gx=+pr[0], gz=+pr[1];
      var cc=cellCenter(gx,gz), neighbors=_rockPassableNeighbors(passable,gx,gz);
      var wKey=(gx-1)+'_'+gz, eKey=(gx+1)+'_'+gz, nKey=gx+'_'+(gz-1), sKey=gx+'_'+(gz+1);
      if(!neighbors.w) addFace(cc.x-CELL/2, wallH/2, cc.z, wallT, wallH, CELL+wallT*2, fullMaze[wKey]?{gx:gx-1,gz:gz}:null);
      if(!neighbors.e) addFace(cc.x+CELL/2, wallH/2, cc.z, wallT, wallH, CELL+wallT*2, fullMaze[eKey]?{gx:gx+1,gz:gz}:null);
      if(!neighbors.n) addFace(cc.x, wallH/2, cc.z-CELL/2, CELL+wallT*2, wallH, wallT, fullMaze[nKey]?{gx:gx,gz:gz-1}:null);
      if(!neighbors.s) addFace(cc.x, wallH/2, cc.z+CELL/2, CELL+wallT*2, wallH, wallT, fullMaze[sKey]?{gx:gx,gz:gz+1}:null);
      var ceil=new THREE.Mesh(new THREE.BoxGeometry(CELL-0.05,0.22,CELL-0.05),ceilMat);
      ceil.position.set(cc.x,wallH-0.1,cc.z); ceil.receiveShadow=true; scene.add(ceil); S.rockWalls.push(ceil);
      var openNS=neighbors.n||neighbors.s, openEW=neighbors.w||neighbors.e;
      if(openNS&&!openEW) addSupportFrame(cc,0,false);
      else if(openEW&&!openNS) addSupportFrame(cc,Math.PI/2,false);
      else addSupportFrame(cc,0,true);
    });
    // "LOCKED" signpost at the nearest frontier wall target
    var best=null, miner=(S&&S.miner)?S.miner.position:null;
    (S.rockWallTargets||[]).forEach(function(w){
      if(!w.userData||!w.userData.rockWallTarget) return;
      var d=miner?((w.position.x-miner.x)*(w.position.x-miner.x)+(w.position.z-miner.z)*(w.position.z-miner.z)):0;
      if(!best || d<best.d) best={w:w,d:d};
    });
    if(best){
      var lbl=label('⛰️ MINE WALL');
      lbl.position.set(best.w.position.x, wallH+0.4, best.w.position.z);
      scene.add(lbl); S.rockWalls.push(lbl);
    }
  }
  function _buildRockHaulTracks(scene,CELL,half){
    var THREE=S.THREE;
    S.rockRails=S.rockRails||[];
    S.rockRails.forEach(function(r){ scene.remove(r); }); S.rockRails=[];
    var passable=_activeRockPassable();
    var railMat=new THREE.MeshStandardMaterial({color:0x8c9198,metalness:0.78,roughness:0.28});
    var tieMat=new THREE.MeshStandardMaterial({color:0x4f341c,roughness:1});
    var ballastMat=new THREE.MeshStandardMaterial({color:0x5f584f,roughness:1});
    function push(obj){ scene.add(obj); S.rockRails.push(obj); }
    function addSegment(cc,dir){
      var ns=dir==='ns', long=CELL*0.88, bedW=0.88, railOff=0.24, step=long/4;
      var g=new THREE.Group();
      var bed=new THREE.Mesh(new THREE.BoxGeometry(ns?bedW:long,0.08,ns?long:bedW),ballastMat);
      bed.position.y=0.03; bed.receiveShadow=true; g.add(bed);
      for(var ti=-2;ti<=2;ti++){
        var tie=new THREE.Mesh(new THREE.BoxGeometry(ns?0.92:0.16,0.09,ns?0.16:0.92),tieMat);
        if(ns) tie.position.set(0,0.07,ti*step); else tie.position.set(ti*step,0.07,0);
        tie.castShadow=tie.receiveShadow=true; g.add(tie);
      }
      [-railOff,railOff].forEach(function(off){
        var rail=new THREE.Mesh(new THREE.BoxGeometry(ns?0.07:long,0.08,ns?long:0.07),railMat);
        if(ns) rail.position.set(off,0.12,0); else rail.position.set(0,0.12,off);
        rail.castShadow=rail.receiveShadow=true; g.add(rail);
      });
      g.position.set(cc.x,0,cc.z); push(g);
    }
    Object.keys(passable).forEach(function(key){
      var pr=key.split('_'), gx=+pr[0], gz=+pr[1], cc=_tunnelCellCenter(gx,gz,CELL,half), n=_rockPassableNeighbors(passable,gx,gz);
      if(n.n||n.s) addSegment(cc,'ns');
      if(n.e||n.w) addSegment(cc,'ew');
    });
  }
  function drillMesh(scene,x,z){ var THREE=S.THREE,g=new THREE.Group();
    var kk=K();
    if(kk){
      var tim=kk.mat(kk.tex.woodGrain({base:'#5e4128',repeat:[1,3]}),{roughness:1}), iron=new THREE.MeshStandardMaterial({color:0x33302c,metalness:0.75,roughness:0.45}), brass=new THREE.MeshStandardMaterial({color:0xc9a14a,metalness:0.95,roughness:0.3});
      g.add(new THREE.Mesh(new THREE.BoxGeometry(2.4,0.16,1.8),kk.mat(kk.tex.planks({base:'#6f5130',boards:8}),{})));
      var tower=new THREE.Group();
      [[-0.6,-0.6],[0.6,-0.6],[0.6,0.6],[-0.6,0.6]].forEach(function(c){ var leg=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.08,3.2,6),tim); leg.position.set(c[0]*0.8,1.6,c[1]*0.8); leg.rotation.x=c[1]*-0.12; leg.rotation.z=c[0]*0.12; tower.add(leg); });
      [1.0,2.1].forEach(function(yy){ var ring=new THREE.Mesh(new THREE.BoxGeometry(1.0,0.06,1.0),tim); ring.position.y=yy; tower.add(ring); });
      var head=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.4,0.7),iron); head.position.y=3.2; tower.add(head);
      var shaft=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,2.2,8),iron); shaft.position.y=1.9; shaft.name='drillShaft'; tower.add(shaft); S.drillShaft=shaft;
      var bit=new THREE.Mesh(new THREE.ConeGeometry(0.2,0.9,10),iron); bit.rotation.x=Math.PI; bit.position.y=0.9; bit.userData.homeY=0.9; bit.name='drillBit';
      for(var fl=0;fl<3;fl++){ var fin=new THREE.Mesh(new THREE.BoxGeometry(0.02,0.7,0.34),iron); fin.rotation.y=fl*Math.PI/3; bit.add(fin); }
      tower.add(bit); S.drillBit=bit;
      g.add(tower); S.drillMeshBuilt=tower; if(!S.drill) setGhost(tower,true);
      var boiler=new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.35,1.1,16),iron); boiler.position.set(1.4,0.75,0.3); g.add(boiler);
      var stack=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.09,1.0,8),iron); stack.position.set(1.4,1.8,0.3); g.add(stack);
      [0.4,1.0].forEach(function(hy){ var band=new THREE.Mesh(new THREE.TorusGeometry(0.36,0.015,5,16),brass); band.rotation.x=Math.PI/2; band.position.set(1.4,hy,0.3); g.add(band); });
      var fly=kk.wheel(0.4,8,iron); fly.position.set(1.4,0.6,-0.45); g.add(fly); S.drillFly=fly;
      var lever=new THREE.Group(); lever.add(new THREE.Mesh(new THREE.CylinderGeometry(0.022,0.028,0.55,8),tim)); var knob=new THREE.Mesh(new THREE.SphereGeometry(0.05,8,8),brass); knob.position.y=0.28; lever.add(knob);
      // Lever on a pivot so it swings toward the operator standing in front of it (+z)
      var leverPivot=new THREE.Group(); leverPivot.position.set(0.9,0.62,0.78); leverPivot.rotation.y=Math.PI/2; g.add(leverPivot);
      var leverBase=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.12,0.12),iron); leverPivot.add(leverBase);
      lever.position.set(0,0.06,0); lever.children[0].position.y=0.27; knob.position.y=0.55; lever.rotation.z=-0.45; lever.name='drillLever'; leverPivot.add(lever); S.drillLever=lever;
      var stand=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.55,0.1),tim); stand.position.set(0.9,0.3,0.78); g.add(stand);
      if(S.envMap) kk.applyEnv(g,S.envMap,0.7);
      g.position.set(x,0,z); scene.add(g);
      if(S.smokeFX){ S.drillSmoke=S.smokeFX.emitter(x+1.4,2.4,z+0.3,{rate:0,size:0.3,grow:2.2,life:3.5,color:0xb8b2aa,opacity:0.45}); }
      var ld=label('🛠️ DRILL'); ld.position.set(x,4.2,z); scene.add(ld); g.userData={kind:'drill'}; return g;
    }    g.add(mesh(new THREE.BoxGeometry(1.6,0.14,1.6),0x5f4527,0,0.07,0));
    var tower=new THREE.Group();
    [[-0.6,-0.6],[0.6,-0.6],[0.6,0.6],[-0.6,0.6]].forEach(function(c){ var leg=mesh(new THREE.CylinderGeometry(0.05,0.07,2.4,6),0x3a2f28,c[0],1.2,c[1]); leg.rotation.x=c[1]*-0.18; leg.rotation.z=c[0]*0.18; tower.add(leg); });
    tower.add(mesh(new THREE.BoxGeometry(0.8,0.5,0.8),0x27313b,0,2.45,0));
    var bit=mesh(new THREE.ConeGeometry(0.22,1.4,8),0x8a8f98,0,0.9,0); bit.rotation.x=Math.PI; bit.material.metalness=0.7; bit.userData.homeY=bit.position.y; tower.add(bit); S.drillBit=bit;
    var lever=new THREE.Group();
    lever.add(mesh(new THREE.CylinderGeometry(0.022,0.028,0.5,8),0x6e4b2b,0,0.22,0));
    lever.add(mesh(new THREE.SphereGeometry(0.05,8,8),0x8a8f98,0,0.46,0));
    lever.position.set(0.72,0.78,0.4); lever.rotation.z=-0.45; lever.name='drillLever'; g.add(lever); S.drillLever=lever;
    g.add(tower); S.drillMeshBuilt=tower; if(!S.drill) setGhost(tower,true);
    g.position.set(x,0,z); scene.add(g);
    var l=label('🛠️ DRILL'); l.position.set(x,3.4,z); scene.add(l); g.userData={kind:'drill'}; return g; }
  function spawnDust(x,y,z){ var THREE=S.THREE,n=26,posArr=new Float32Array(n*3),vel=[];
    for(var i=0;i<n;i++){ posArr[i*3]=x+(Math.random()-0.5)*0.5; posArr[i*3+1]=y+Math.random()*0.15; posArr[i*3+2]=z+(Math.random()-0.5)*0.5;
      vel.push([(Math.random()-0.5)*1.6, 1.2+Math.random()*1.6, (Math.random()-0.5)*1.6]); }
    var geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.BufferAttribute(posArr,3));
    var mat=new THREE.PointsMaterial({color:S.mineType==='rock'?0x9a938a:0xd9b984,size:0.14,transparent:true,opacity:0.9,depthWrite:false});
    var pts=new THREE.Points(geo,mat); S.scene.add(pts);
    S.dusts.push({pts:pts,vel:vel,life:0.7,max:0.7}); }

  /* Spawn small rock-chunk debris that flies briefly toward the player camera then arcs down */
  function spawnRubble(cx,cy,cz){
    if(!S||!S.miner) return;
    var THREE=S.THREE;
    S.rubbles=S.rubbles||[];
    var miner=S.miner.position;
    // Direction toward player (normalized, only xz plane)
    var dx=miner.x-cx, dz=miner.z-cz, dist=Math.hypot(dx,dz)||1;
    var nx=dx/dist, nz=dz/dist;
    var chunkCount=4+Math.floor(Math.random()*4);
    for(var ri=0;ri<chunkCount;ri++){
      var geo=new THREE.DodecahedronGeometry(0.04+Math.random()*0.07,0);
      var mat=new THREE.MeshStandardMaterial({color:S.mineType==='rock'?0x7a7068:0xb89860,roughness:1,flatShading:true});
      var chunk=new THREE.Mesh(geo,mat); chunk.castShadow=true;
      chunk.position.set(cx+(Math.random()-0.5)*0.4, cy+0.2+Math.random()*0.2, cz+(Math.random()-0.5)*0.4);
      S.scene.add(chunk);
      // Velocity: burst mostly toward player with slight random spread, then gravity pulls it down
      var speed=2.5+Math.random()*2.5;
      S.rubbles.push({
        m:chunk,
        vx:(nx*0.7+(Math.random()-0.5)*0.6)*speed,
        vy:1.2+Math.random()*2.2,
        vz:(nz*0.7+(Math.random()-0.5)*0.6)*speed,
        life:0.6+Math.random()*0.3
      });
    }
  }

  function buildScene(){
    var THREE = S.THREE;
    S.yaw=0; S.pitch=-0.14; S.cellDepth=S.savedCellDepth||{}; S.swing=0; S.bobT=0;
    var w=S.overlay.clientWidth, h=S.overlay.clientHeight;
    // phones: fewer pixels, no MSAA, cheaper shadows underground (the tunnels were what lagged)
    var _mob=S._mobile=(/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||Math.min(screen.width,screen.height)<760);
    var _under=S.mineType==='rock'||S.mineType==='gem';
    // (2026-10-16) phones: default GPU power + 1× pixels; the page used to reload when the phone ran out of graphics memory
    var renderer=new THREE.WebGLRenderer({canvas:S.canvas,antialias:!_mob,powerPreference:_mob?'default':'high-performance'});
    try{ S.canvas.addEventListener('webglcontextlost',function(ev){ ev.preventDefault(); if(!S||S.disposed) return; S._ctxLost=true;
        try{ persist(); reportCamp(true); _settleCamp(); }catch(_){}
        try{ S.hud.msg('📱 Your phone paused the 3D graphics to save memory. Your camp is saved — the mine will reopen in a moment.'); }catch(_){} },false);
      S.canvas.addEventListener('webglcontextrestored',function(){ if(S) S._ctxLost=false; },false); }catch(_){}
    (window.__tmSnapHooks=window.__tmSnapHooks||[]).m3d=function(){ try{ if(S.renderer&&S.scene&&S.camera) S.renderer.render(S.scene,S.camera); }catch(_){} };
    renderer.setPixelRatio(_mob?1:Math.min(2,window.devicePixelRatio||1)); renderer.setSize(w,h);
    renderer.shadowMap.enabled=!(_mob&&_under); renderer.shadowMap.type=_mob?THREE.BasicShadowMap:THREE.PCFSoftShadowMap;
    if(THREE.sRGBEncoding!==undefined) renderer.outputEncoding=THREE.sRGBEncoding;
    if(THREE.ACESFilmicToneMapping!==undefined){ renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=0.92; }
    var scene=new THREE.Scene(); S.scene=scene; S.renderer=renderer;
    var isRock=S.mineType==='rock';
    var isGem=S.mineType==='gem';
    var GRID=8, CELL=1.4, half=(GRID*CELL)/2;
    if(isGem){
      renderer.setClearColor(0x0a0618, 1);
      scene.background=new THREE.Color(0x0a0618);
      scene.fog=new THREE.Fog(0x080520,5,32);
    } else if(isRock){
      renderer.setClearColor(0x080605, 1);
      scene.background=new THREE.Color(0x080605);
      // Fog tight like cave-experience.html: torch does the revealing, not ambient light
      scene.fog=new THREE.Fog(0x0a0805,5,32);
    } else {
      renderer.setClearColor(0x7fb5e0, 1);
      // Solid sky-blue colour — more reliable than CanvasTexture across GPU/browser combos.
      scene.background=new THREE.Color(0x7fb5e0);
      scene.fog=new THREE.Fog(0xe2bd90,55,175);
    }
    // Guard against zero-size canvas (e.g. during fullscreen transition on mobile)
    var safeW=w||window.innerWidth||800, safeH=h||window.innerHeight||600;
    var camera=new THREE.PerspectiveCamera(_fovFor(safeW,safeH),safeW/safeH,0.05,500); S.camera=camera;
    var hemi=new THREE.HemisphereLight(isGem?0x4a1880:isRock?0x3a3028:0xa8ccee,isGem?0x12083a:isRock?0x1e1810:0x8a6a42,isGem?0.30:isRock?0.42:0.5); scene.add(hemi); S.hemi=hemi;
    // Ambient fallback ensures meshes remain visible even if directional lights fail
    var amb=new THREE.AmbientLight(0xffffff, isGem?0.18:isRock?0.22:0.18); scene.add(amb); S.ambient=amb;
    var sun=new THREE.DirectionalLight(isGem?0x6040a0:isRock?0x6a5840:0xffe8c0,isGem?0.20:isRock?0.35:1.6); sun.position.set(38,42,14); sun.castShadow=true;
    sun.shadow.mapSize.width=S._mobile?1024:2048; sun.shadow.mapSize.height=S._mobile?1024:2048; sun.shadow.bias=-0.0004;
    sun.shadow.camera.near=1; sun.shadow.camera.far=180;
    sun.shadow.camera.left=-45; sun.shadow.camera.right=45; sun.shadow.camera.top=45; sun.shadow.camera.bottom=-45;
    scene.add(sun); S.sun=sun;
    var fill=new THREE.DirectionalLight(isGem?0x301860:isRock?0x2a2420:0x9db4d8,isGem?0.06:isRock?0.08:0.22); scene.add(fill); S.fill=fill;
    // Image-based lighting + sky dome from the 3D kit (realistic metal/glass/wood response)
    (function(){ var kk=K(); if(!kk) return;
      try{ S.envMap=kk.environment(renderer, (isRock||isGem)?{dark:isGem?0x1a1030:0x1a1612}:{top:'#8aa6c0',horizon:'#e9dcc4',ground:'#b08a5a'}); }catch(e){}
      if(!isRock&&!isGem){ var dome=kk.skyDome('#3f7fc0','#cfe0ec','#d8bf94'); scene.add(dome); S.skyDome=dome; hemi.intensity=0.32; }
      S.sandFX=kk.SandFX(scene,{color:isGem?0x5a3a8a:isRock?0x8a8378:0xd6b27a,size:isRock?0.045:0.04});
      S.smokeFX=kk.SmokeFX(scene);
    })();
    // ── Player torch: a warm point light that follows the miner so the cave
    // reveals as you move (the defining ameo-cave effect). Rock/gem only. ──
    if(isRock||isGem){
      var torch=new THREE.PointLight(isGem?0xbb77ff:0xffb060, isGem?3.5:4.2, isGem?70:65, 1.05);
      torch.position.set(0,1.7,0); scene.add(torch); S.caveTorch=torch;
      // Second warm close-range fill light (makes the 1-2m area around player very warm and visible)
      var torchFill=new THREE.PointLight(isGem?0x9944dd:0xff8a3a, isGem?1.8:2.0, isGem?18:16, 1.4);
      torchFill.position.set(0,1.2,0); scene.add(torchFill); S.caveTorchFill=torchFill;
    }
    if(!isRock && !isGem){
      var sunDisc=new THREE.Mesh(new THREE.CircleGeometry(10,32), new THREE.MeshBasicMaterial({color:0xffe9b0,fog:false})); sunDisc.position.set(70,60,-120); scene.add(sunDisc); S.sunDisc=sunDisc;
      (function(){ var gc=document.createElement('canvas'); gc.width=128; gc.height=128; var gx=gc.getContext('2d');
        var gg=gx.createRadialGradient(64,64,6,64,64,64); gg.addColorStop(0,'rgba(255,240,190,0.85)'); gg.addColorStop(1,'rgba(255,240,190,0)');
        gx.fillStyle=gg; gx.fillRect(0,0,128,128);
        var halo=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(gc),transparent:true,fog:false}));
        halo.scale.set(46,46,1); halo.position.set(70,60,-119); scene.add(halo); S.sunHalo=halo; })();
    }
    var groundTex=_sandTex(isGem?'#1a0e38':isRock?'#7d786f':'#c9a05e'), groundBump=groundTex;
    groundTex.repeat.set(0.05,0.05); // ShapeGeometry UVs are in world units
    (function(){ var kk=K(); if(kk&&!isRock&&!isGem){ var gs=kk.tex.setRepeat(kk.tex.sand({base:'#cfa86c'}),0.09,0.09); groundTex=gs.map; groundBump=gs.bump; } })();
    var gShape=new THREE.Shape(); gShape.moveTo(-300,-300); gShape.lineTo(300,-300); gShape.lineTo(300,300); gShape.lineTo(-300,300); gShape.closePath();
    var gHole=new THREE.Path(); var hs=17.8; gHole.moveTo(-hs,-hs); gHole.lineTo(hs,-hs); gHole.lineTo(hs,hs); gHole.lineTo(-hs,hs); gHole.closePath(); gShape.holes.push(gHole);
    var ground=new THREE.Mesh(new THREE.ShapeGeometry(gShape), new THREE.MeshStandardMaterial({map:groundTex,bumpMap:groundBump,bumpScale:0.035,roughness:1,metalness:isGem?0.25:0,color:isGem?0x1a0e38:0xffffff}));
    ground.rotation.x=-Math.PI/2; ground.position.y=-0.03; ground.receiveShadow=true; scene.add(ground);
    if(isGem){
      // ── Crystal Cavern: enclosing displaced rock dome (BackSide) ──────────
      _buildCaveShell(scene, true);
      // ── Crystal maze tunnels: corridor walls with crystal formations ───────
      _buildGemTierWalls(scene, GRID, CELL, half);
      // ── Water drips and reflective pools ─────────────────────────────────
      _buildGemWater(scene, _passableCells(3), CELL, half);
      // Cave wall dark crystalline rock ring (background depth behind maze) ─
      (function(){ var wallMat=new THREE.MeshStandardMaterial({color:0x1a0e38,roughness:0.85,metalness:0.28,flatShading:true});
        for(var wi4=0;wi4<14;wi4++){ var wa4=wi4/14*Math.PI*2, wd4=40+((wi4*13)%10);
          var slab4=new THREE.Mesh(_jitterGeo(new THREE.BoxGeometry(12+((wi4*7)%6),6+((wi4*11)%6),5,3,3,1),1.2),wallMat);
          slab4.position.set(Math.cos(wa4)*wd4, 2.5, Math.sin(wa4)*wd4);
          slab4.rotation.y=wa4+Math.PI/2; slab4.castShadow=slab4.receiveShadow=true; scene.add(slab4); } })();
      // Gem Warehouse building at north wall
      (function(){
        var wx=0, wz=-(half+9);
        var warehouseGroup=new THREE.Group();
        var bMat=new THREE.MeshStandardMaterial({color:0x2a1250,roughness:0.7,metalness:0.45,flatShading:true});
        var bRoofMat=new THREE.MeshStandardMaterial({color:0x9b30d4,roughness:0.4,metalness:0.6,emissive:0x3a1060,emissiveIntensity:0.4,flatShading:true});
        var body=new THREE.Mesh(new THREE.BoxGeometry(8,3,5),bMat); body.position.y=1.5; body.castShadow=body.receiveShadow=true; warehouseGroup.add(body);
        var roof=new THREE.Mesh(new THREE.ConeGeometry(5.8,1.8,4),bRoofMat); roof.position.y=4.0; roof.rotation.y=Math.PI/4; warehouseGroup.add(roof);
        var door=new THREE.Mesh(new THREE.BoxGeometry(1.4,2.2,0.15),new THREE.MeshStandardMaterial({color:0x5a20c0,roughness:0.5,metalness:0.8,emissive:0x8040e0,emissiveIntensity:0.8}));
        door.position.set(0,1.1,2.52); warehouseGroup.add(door);
        var doorLight=new THREE.PointLight(0xb060ff,1.8,12); doorLight.position.set(0,3.2,2.8); warehouseGroup.add(doorLight);
        var wLabel=label('💎 Gem Warehouse'); wLabel.position.set(0,5.5,0); warehouseGroup.add(wLabel);
        warehouseGroup.position.set(wx,0,wz);
        var bProxy=new THREE.Mesh(new THREE.BoxGeometry(8,5,5),new THREE.MeshBasicMaterial({visible:false}));
        bProxy.position.copy(warehouseGroup.position); bProxy.position.y=2.5;
        bProxy.userData={kind:'gemwarehouse'}; scene.add(bProxy);
        S.buildings=S.buildings||{}; S.buildings.gemwarehouse=bProxy;
        scene.add(warehouseGroup);
      })();
    } else if(isRock){
      // Enclosing displaced rock cavern — smooth FBM walls, instanced stalactites
      _buildCaveShell(scene, false);
      // God-ray: visible light shaft from a crack in the cave ceiling (ameo signature)
      (function(){
        var grSpot=new THREE.SpotLight(0xffcf8f, 5.5, 110, 0.16, 0.88, 1.15);
        grSpot.position.set(-4, 38, -7); grSpot.target.position.set(-4, 0, -7);
        scene.add(grSpot); scene.add(grSpot.target);
        // Visible cone (additive blending = volumetric dust-mote effect)
        var grH=38, grR=8;
        var grCone=new THREE.Mesh(new THREE.ConeGeometry(grR, grH, 40, 1, true),
          new THREE.MeshBasicMaterial({color:0xffce86, transparent:true, opacity:0.055,
            side:THREE.DoubleSide, blending:THREE.AdditiveBlending, depthWrite:false, fog:false}));
        grCone.position.set(-4, grH/2, -7); scene.add(grCone);
        // Bright dust pool where the beam lands
        var grPool=new THREE.Mesh(new THREE.CircleGeometry(grR*0.8, 40),
          new THREE.MeshBasicMaterial({color:0xffce86, transparent:true, opacity:0.14,
            blending:THREE.AdditiveBlending, depthWrite:false, fog:false}));
        grPool.rotation.x=-Math.PI/2; grPool.position.set(-4, 0.05, -7); scene.add(grPool);
      })();
      // Gold veins glinting in the rock walls
      (function(){
        var veinMat=new THREE.MeshStandardMaterial({color:0xffbf40,emissive:0x6a4a00,emissiveIntensity:0.55,metalness:0.92,roughness:0.3});
        for(var vi=0;vi<14;vi++){
          var va=vi*0.47, vr=16+((vi*13)%20);
          var vein=new THREE.Mesh(new THREE.IcosahedronGeometry(0.22+((vi*11)%4)*0.06,0),veinMat);
          vein.position.set(Math.cos(va)*vr, 0.8+((vi*7)%10)*0.6, Math.sin(va)*vr); scene.add(vein);
        }
      })();
      // Torch sconces on cave walls — warm amber light revealing the tunnel
      (function(){ var torchLocs=[
        [half+16,half+2],[-(half+16),half+2],[half+16,-(half+6)],[-(half+16),-(half+6)],
        [half+6,-(half+14)],[-(half+6),-(half+14)],[3,half+18],[3,-(half+18)],
        [half+10,0],[-(half+10),0]];
        torchLocs.forEach(function(lc){
          var tg2=new THREE.Group();
          tg2.add(mesh(new THREE.CylinderGeometry(0.07,0.09,0.5,6),0x6b4a2a,0,0.25,0));
          var fl3=new THREE.Mesh(new THREE.ConeGeometry(0.1,0.28,7),new THREE.MeshStandardMaterial({color:0xff8a1a,emissive:0xff5500,emissiveIntensity:1.6,transparent:true,opacity:0.88}));
          fl3.position.y=0.6; tg2.add(fl3);
          var tl=new THREE.PointLight(0xff9a2a, 1.8, 18); tl.position.y=0.7; tg2.add(tl);
          tg2.position.set(lc[0],2.0,lc[1]); scene.add(tg2); }); })();
    } else {
      _addMesas(scene);
      (function(){ var wallMat=new THREE.MeshStandardMaterial({color:0xa5713d,roughness:1,flatShading:true});
        for(var wi2=0;wi2<9;wi2++){ var wa=wi2/9*Math.PI*2+0.18, wd=38+((wi2*17)%8);
          var slab=new THREE.Mesh(_jitterGeo(new THREE.BoxGeometry(14+((wi2*7)%6),16+((wi2*11)%9),5,3,3,1),1.6),wallMat);
          slab.position.set(Math.cos(wa)*wd, 5.5, Math.sin(wa)*wd);
          slab.rotation.y=wa+Math.PI/2; slab.castShadow=slab.receiveShadow=true; scene.add(slab); } })();
    }

    // deformable dig terrain — the sand pit craters where you dig
    var TS=36,SEG=72;
    var tg=new THREE.PlaneGeometry(TS,TS,SEG,SEG); tg.rotateX(-Math.PI/2);
    var PAL=isGem?{r:0.18,g:0.10,b:0.36}:(S.mineType==='rock')?{r:0.50,g:0.47,b:0.43}:{r:0.78,g:0.62,b:0.40}; S.pal=PAL;
    var pos=tg.attributes.position, vc=[];
    for(var i=0;i<pos.count;i++){ pos.setY(i,(Math.random()-0.5)*0.06); vc.push(PAL.r,PAL.g,PAL.b); }
    tg.setAttribute('color',new THREE.Float32BufferAttribute(vc,3));
    tg.computeVertexNormals();
    // Rock mine: use the proper rock texture for a solid mine floor (not sandy deformable terrain).
    // Gem mine and sand mine keep the sand texture tinted for their environment.
    var digTex=isRock?_rockTex('#5f5a52',['#8a7a55','#a89868','#57503f','#c9a24a']):_sandTex(isGem?'#241048':'#dfc08a');
    if(!isRock) digTex.repeat.set(9,9);
    var digBump=digTex;
    (function(){ var kk=K(); if(kk&&!isRock&&!isGem){ var ds=kk.tex.setRepeat(kk.tex.sand({base:'#e2c48e'}),5,5); digTex=ds.map; digBump=ds.bump; } })();
    var terrain=new THREE.Mesh(tg,new THREE.MeshStandardMaterial({map:digTex,bumpMap:digBump,bumpScale:0.03,vertexColors:true,roughness:1,metalness:isGem?0.20:0}));
    terrain.receiveShadow=true; scene.add(terrain);
    S.terrain=terrain; S.tGeo=tg; S.tSize=TS; S.tSeg=SEG;
    // FBM floor displacement: organic uneven cave rock for rock/gem mines (cave-experience.html style)
    if(isRock||isGem){
      var _fp=tg.attributes.position;
      for(var _fi=0;_fi<_fp.count;_fi++){
        var _fx=_fp.getX(_fi), _fz=_fp.getZ(_fi);
        var _fv=Math.sin(_fx*0.32)*Math.cos(_fz*0.28)*0.38
               +Math.sin(_fx*0.78+1.2)*Math.cos(_fz*0.64)*0.15
               +Math.sin(_fx*1.55+0.7)*Math.cos(_fz*1.38+0.5)*0.06;
        _fp.setY(_fi, _fv);
      }
      _fp.needsUpdate=true; tg.computeVertexNormals();
    }

    if(!isRock && !isGem){
      var rim=new THREE.Mesh(new THREE.TorusGeometry(half+0.7,0.09,6,42), new THREE.MeshStandardMaterial({color:0x7a5a2a,roughness:1}));
      rim.rotation.x=Math.PI/2; rim.position.y=0.12; scene.add(rim);
      (function(){ var shoreWood=_woodTex('#6a4a26');
        for(var sp=0; sp<14; sp++){ var sa=sp/14*Math.PI*2, sr=half+1.0;
          var post=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.09,0.9,7),new THREE.MeshStandardMaterial({map:shoreWood,roughness:1}));
          post.position.set(Math.cos(sa)*sr,0.45,Math.sin(sa)*sr); post.rotation.z=(Math.random()-0.5)*0.08; post.castShadow=true; scene.add(post);
          var plank=new THREE.Mesh(new THREE.BoxGeometry(2.2,0.14,0.05),new THREE.MeshStandardMaterial({map:shoreWood,bumpMap:shoreWood,bumpScale:0.04,roughness:1}));
          plank.position.set(Math.cos(sa+0.22)*sr,0.62,Math.sin(sa+0.22)*sr); plank.rotation.y=-sa-0.22+Math.PI/2; plank.castShadow=true; scene.add(plank); } })();
    }
    // Rock mine: build corridor tunnel walls and optional haul tracks
    // Gem mine: build crystal maze walls (same corridor layout, full tier)
    if(isRock){
      _buildRockTierWalls(scene,GRID,CELL,half);
      if(S.tracks) _buildRockHaulTracks(scene,CELL,half);
    }
    if(isGem){
      // Gem mine wall rebuild happens inside _buildGemTierWalls called above;
      // nothing extra needed here. Collision uses _isPointInsideUnlockedRockTunnel.
    }

    // Re-carve previously dug cells — sand mine only; rock/gem mines use a solid floor
    if(!isRock&&!isGem){ Object.keys(S.cellDepth).forEach(function(k){
      var pr=k.split('_'), gx=+pr[0], gz=+pr[1];
      var cx=(gx+0.5)*CELL-half, cz=(gz+0.5)*CELL-half;
      for(var d=0;d<S.cellDepth[k];d++) deformPit(cx,cz,0.55,1.7);
    }); }
    // Restore a dropped pass-out sack if one exists
    if(S.sack&&S.sack.pos){ _spawnSackMesh(S.sack.pos.x,S.sack.pos.y,S.sack.pos.z); }

    // player rig (first-person — no visible body)
    // Rock/gem mines: player starts AT the entrance (south edge), facing inward (north)
    var minerStartZ = (isRock||isGem) ? (half - CELL * 0.5) : (half + 5);
    S.minerStartZ = minerStartZ;
    var miner=new THREE.Group(); miner.position.set(0,0,minerStartZ); scene.add(miner); S.miner=miner;
    S._exitingRock=false; S._enteringRock=false; S._enteringGem=false; // reset transition gates
    if(isRock||isGem){ S.yaw = 0; S.pitch = -0.06; } // face north into the mine
    scene.add(camera);
    S.viewmodel=_buildViewmodel(); camera.add(S.viewmodel);
    // Lamp: mix a short-range glow with a forward headlamp beam for the rock mine
    var lamp=new THREE.PointLight(0xffb45a,0,18); lamp.position.set(0.08,-0.08,-0.22); camera.add(lamp); S.lamp=lamp;
    var lampFill=new THREE.PointLight(0xffcc88,0,15); lampFill.position.set(-0.18,-0.12,-0.2); camera.add(lampFill); S.lampFill=lampFill;
    var lampBeam=new THREE.SpotLight(0xfff0b8,0,42,0.62,0.72,1.25); lampBeam.position.set(0,-0.02,-0.08); lampBeam.castShadow=false;
    var lampBeamTarget=new THREE.Object3D(); lampBeamTarget.position.set(0,-0.18,-12);
    camera.add(lampBeam); camera.add(lampBeamTarget); lampBeam.target=lampBeamTarget;
    S.lampBeam=lampBeam; S.lampBeamTarget=lampBeamTarget;

    // town
    S.buildings = {};
    S.buildings.merchant = building(scene, half+9, 2,     {base:'#8a5a2b', sign:'MERCHANT',      label:'💰 MERCHANT',      kind:'merchant', h:3.2});
    S.buildings.store    = building(scene, -(half+9), 2,  {base:'#6e5230', sign:'GENERAL STORE', label:'🛒 GENERAL STORE', kind:'store',    h:3.4, w:5.2});
    S.buildings.bank     = building(scene, 0, -(half+11), {base:'#7d6a52', sign:'BANK',          label:'🏦 BANK',          kind:'bank',     h:5.8, w:4.6, stories:2});
    S.buildings.furnace  = furnaceMesh(scene, half+3, 0, half+5);
    if(!isRock&&!isGem) _buildPlotImprovements(scene, half);
    S.buildings.train    = trainMesh(scene, -(half+4), 0, -(half+12));
    S.buildings.oilrig   = oilRigMesh(scene, half+16, 0, -(half-2.1));   // behind the merchant, right of the drill yard (Ryan 2026-10-13 layout)
    wheelbarrow(scene, 2.2, half+2.2, 0.6);
    (function(){ var kk=K(); if(!kk) return;
      var cf=new THREE.Group(), stoneM=kk.mat(kk.tex.rock({base:'#7d756c',repeat:[1,1]}),{roughness:1,bump:0.1}), logM=kk.mat(kk.tex.woodGrain({base:'#4f3520'}),{roughness:1});
      for(var st2=0;st2<11;st2++){ var sa=st2/11*Math.PI*2, rk=new THREE.Mesh(new THREE.DodecahedronGeometry(0.15+Math.random()*0.06,1),stoneM); rk.position.set(Math.cos(sa)*0.62,0.08,Math.sin(sa)*0.62); rk.scale.y=0.7; rk.rotation.set(Math.random()*3,Math.random()*3,0); rk.castShadow=true; cf.add(rk); }
      for(var li=0;li<5;li++){ var lg=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.08,0.95,7),logM); lg.rotation.z=1.15; lg.rotation.y=li/5*Math.PI*2; lg.position.y=0.22; cf.add(lg); }
      var ash=new THREE.Mesh(new THREE.CircleGeometry(0.5,16),new THREE.MeshStandardMaterial({color:0x1c1714,roughness:1})); ash.rotation.x=-Math.PI/2; ash.position.y=0.02; cf.add(ash);
      var fire=kk.fire(1.2); fire.position.y=0.12; cf.add(fire); S.campFire=fire; S.campFlame=null;
      if(kk.energySparks) S.campSparks=kk.energySparks(scene,-2.6,0.55,half+3.2);
      var fl2=new THREE.PointLight(0xff8a2a,1.0,8); fl2.position.y=0.7; cf.add(fl2); S.campFireLight=fl2;
      [0,1].forEach(function(sd){ var st=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.9,0.08),logM); st.position.set(sd?0.7:-0.7,0.45,0); cf.add(st); });
      var bar=new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.02,1.5,6),new THREE.MeshStandardMaterial({color:0x222222,metalness:0.7})); bar.rotation.z=Math.PI/2; bar.position.y=0.88; cf.add(bar);
      var pot=new THREE.Mesh(new THREE.SphereGeometry(0.2,12,8,0,Math.PI*2,Math.PI/3,Math.PI*2/3),new THREE.MeshStandardMaterial({color:0x1d1d1d,metalness:0.6,roughness:0.5})); pot.position.y=0.62; cf.add(pot);
      cf.position.set(-2.6, 0, half+3.2); scene.add(cf);
      if(S.smokeFX) S.smokeFX.emitter(-2.6,0.9,half+3.2,{rate:2.4,size:0.45,grow:3.2,life:5.5,color:0x8f8a84,opacity:0.4});
      var l5=label('🏕️ CAMP'); l5.scale.multiplyScalar(0.7); l5.position.set(-2.6,2.3,half+3.2); scene.add(l5); S._campBuilt=true; })();
    if(!S._campBuilt) (function(){ var cf=new THREE.Group();
      for(var li=0;li<4;li++){ var log=mesh(new THREE.CylinderGeometry(0.06,0.07,0.9,6),0x4a2f18,0,0.08,0); log.rotation.z=Math.PI/2; log.rotation.y=li*Math.PI/4; cf.add(log); }
      var flame=new THREE.Mesh(new THREE.ConeGeometry(0.18,0.5,7),new THREE.MeshStandardMaterial({color:0xff7a1a,emissive:0xff5500,emissiveIntensity:1.4,transparent:true,opacity:0.92}));
      flame.position.y=0.35; cf.add(flame); S.campFlame=flame;
      for(var st2=0;st2<6;st2++){ var rr2=0.5, sa2=st2/6*Math.PI*2; cf.add(mesh(new THREE.DodecahedronGeometry(0.1,0),0x6a6058,Math.cos(sa2)*rr2,0.08,Math.sin(sa2)*rr2)); }
      var fl2=new THREE.PointLight(0xff8a2a,1.0,7); fl2.position.y=0.6; cf.add(fl2); S.campFireLight=fl2;
      cf.position.set(-2.6, 0, half+3.2); scene.add(cf);
      var l4=label('🏕️ CAMP'); l4.position.set(-2.6,1.7,half+3.2); scene.add(l4); })();
    // (bug report 2026-10-19) log benches round the campfire, at the seats the resting crew use (_campfireSeat)
    if(!isRock && !isGem && !S._fireLogs) (function(){ S._fireLogs=true; var lg=new THREE.Group(), bark=new THREE.MeshStandardMaterial({color:0x5a3a1e,roughness:0.95}), cut=new THREE.MeshStandardMaterial({color:0xb08a5a,roughness:0.9});
      for(var wi=0;wi<4;wi++){ var a=-1.9+wi*1.1, r=1.62, x=Math.cos(a)*r, z=Math.sin(a)*r, L=new THREE.Group();
        var body=new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.15,0.95,10),bark); body.rotation.z=Math.PI/2; L.add(body);
        [-0.48,0.48].forEach(function(e){ var cap=new THREE.Mesh(new THREE.CircleGeometry(0.13,10),cut); cap.position.x=e; cap.rotation.y=e>0?Math.PI/2:-Math.PI/2; L.add(cap); });
        L.position.set(x,0.13,z); L.rotation.y=-a+Math.PI/2; L.traverse(function(o){ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } }); lg.add(L); }
      lg.position.set(-2.6, 0, half+3.2); scene.add(lg); })();
    if(!isRock){
      for (var t=0;t<6;t++){ var ang=t/6*Math.PI*2+0.5; S.trees.push(treeMesh(scene, Math.cos(ang)*(half+7), Math.sin(ang)*(half+7)+half*0.6)); }
      // clay seams ring the sand pit; they grow as the pit is mined out
      for (var cl=0;cl<6;cl++){ var ca=cl/6*Math.PI*2+0.4, cr=half+2.3; var cm=clayMesh(scene, Math.cos(ca)*cr, Math.sin(ca)*cr); cm.userData.seam=true; S.clayNodes.push(cm); }
      cactus(scene, half+12, 7.5); cactus(scene, -(half+6), half+4); cactus(scene, half+19, 4.5);
    }

    _addNPCs(scene, half);
    // CAVE AMENITIES (spec §3): in rock/crystal mines the town is outside the maze
    // walls, so station a skeletal ore-buyer + an ARAYA Energy (⚡) brazier at the
    // tunnel mouth — sell ore and top up energy without leaving the mine.
    if(isRock||isGem){
      var _cb=npcMesh(scene,-0.95,minerStartZ-0.2,{name:'💀 Ore Buyer',role:'merchant',task:'idle',face:Math.PI/2});
      _cb.userData.kind='cavebuyer'; S.buildings.cavebuyer=_cb;
      (function(){ var brz=new THREE.Group();
        brz.add(mesh(new THREE.CylinderGeometry(0.34,0.42,0.5,9),0x3a3f47,0,0.25,0));
        var bFlame=new THREE.Mesh(new THREE.ConeGeometry(0.2,0.55,7),new THREE.MeshStandardMaterial({color:0x39c0ff,emissive:0x1e90ff,emissiveIntensity:1.6,transparent:true,opacity:0.9}));
        bFlame.position.y=0.75; brz.add(bFlame);
        var bLight=new THREE.PointLight(0x4aa8ff,1.1,8); bLight.position.y=0.9; brz.add(bLight);
        brz.position.set(1.05,0,minerStartZ-0.2); scene.add(brz);
        brz.userData={kind:'caveenergy'}; S.buildings.caveenergy=brz;
        var bl=label('Energy'); bl.position.set(1.05,1.7,minerStartZ-0.2); scene.add(bl); })();
    }
    // (Ryan 2026-10-16) EVERY worker is in camp now (it used to draw only the first 4 — all drill hands — so jewelers,
    // miners and bunkhouse builders never showed). They come out one by one from their bunkhouse and walk to their jobs.
    S.workerNpcs=[]; S._spawnAt=0; S._spawnN=0;
    barrel(scene, half+8.6, 5.8); barrel(scene, half+9.4, 6.5); crate(scene, half+7.6, 6.6);
    crate(scene, -(half+8.2), 6.6); barrel(scene, -(half+7.2), 6.0);
    trough(scene, 2.6, -(half+8.2), 0.2);
    // lamp posts stand just outside the front corner of each porch (clear of the roof and the Ore Buyer's sign)
    function porchCorner(bx,bz,lx,lz){ var th=Math.atan2(-bx,-bz); return {x:bx+lx*Math.cos(th)+lz*Math.sin(th), z:bz-lx*Math.sin(th)+lz*Math.cos(th)}; }
    var pcM=porchCorner(half+9,2,-2.95,4.7), pcS=porchCorner(-(half+9),2,3.2,4.7);
    lanternPost(scene, pcM.x, pcM.z); lanternPost(scene, pcS.x, pcS.z); lanternPost(scene, 2.4, half+3.4);
    (function(){ var kk=K(); if(!kk) return;
      var wg=new THREE.Group(), stoneM=kk.mat(kk.tex.rock({base:'#8a8076',repeat:[3,1]}),{roughness:1,bump:0.1}), tim=kk.mat(kk.tex.woodGrain({base:'#5a3c22'}),{}), shingles=kk.mat(kk.tex.planks({base:'#5a4028',boards:6}),{});
      var ring=new THREE.Mesh(new THREE.CylinderGeometry(0.85,0.95,0.85,20,1,true),stoneM); ring.position.y=0.42; ring.material.side=THREE.DoubleSide; ring.castShadow=true; wg.add(ring);
      var lip=new THREE.Mesh(new THREE.TorusGeometry(0.88,0.08,6,24),stoneM); lip.rotation.x=Math.PI/2; lip.position.y=0.85; wg.add(lip);
      var water=new THREE.Mesh(new THREE.CircleGeometry(0.8,20),new THREE.MeshStandardMaterial({color:0x0f2a33,metalness:0.4,roughness:0.08})); water.rotation.x=-Math.PI/2; water.position.y=0.3; wg.add(water);
      [-1,1].forEach(function(sd){ var post=new THREE.Mesh(new THREE.BoxGeometry(0.12,1.9,0.12),tim); post.position.set(sd*0.85,1.0,0); wg.add(post); });
      [-1,1].forEach(function(sd){ var rf=new THREE.Mesh(new THREE.BoxGeometry(2.2,0.05,0.8),shingles); rf.position.set(0,2.1,sd*0.34); rf.rotation.x=sd*0.55; rf.castShadow=true; wg.add(rf); });
      var axle=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,1.8,10),tim); axle.rotation.z=Math.PI/2; axle.position.y=1.45; wg.add(axle);
      var crank=new THREE.Mesh(new THREE.BoxGeometry(0.05,0.35,0.05),new THREE.MeshStandardMaterial({color:0x2a2622,metalness:0.7})); crank.position.set(1.0,1.3,0); wg.add(crank);
      var rope=new THREE.Mesh(new THREE.CylinderGeometry(0.012,0.012,0.9,4),new THREE.MeshStandardMaterial({color:0x8a7250,roughness:1})); rope.position.set(0,0.98,0); wg.add(rope);
      var bucket=new THREE.Mesh(new THREE.CylinderGeometry(0.14,0.11,0.22,12),kk.mat(kk.tex.planks({base:'#6a4a28',vertical:true}),{})); bucket.position.set(0,0.52,0); wg.add(bucket);
      wg.position.set(-(half+3), 0, half+6); scene.add(wg);
      var wl2=label('🪣 WELL'); wl2.position.set(-(half+3),2.9,half+6); scene.add(wl2);
      wg.userData={kind:'well'}; S.buildings.well=wg; S._wellBuilt=true; })();
    if(!S._wellBuilt) (function(){ var wg=new THREE.Group(); var stone2=new THREE.MeshStandardMaterial({map:_stoneTex(),roughness:1});
      var ring2=new THREE.Mesh(new THREE.CylinderGeometry(0.8,0.9,0.7,10),stone2); ring2.position.y=0.35; ring2.castShadow=true; wg.add(ring2);
      wg.add(mesh(new THREE.CylinderGeometry(0.7,0.7,0.1,10),0x123a4a,0,0.72,0));
      [[-0.7,0],[0.7,0]].forEach(function(c){ wg.add(mesh(new THREE.BoxGeometry(0.1,1.3,0.1),0x6b4a2a,c[0],1.0,0)); });
      wg.add(mesh(new THREE.BoxGeometry(1.7,0.12,0.5),0x4a3421,0,1.7,0));
      wg.position.set(-(half+3), 0, half+6); scene.add(wg);
      var wl=label('🪣 WELL'); wl.position.set(-(half+3),2.5,half+6); scene.add(wl);
      wg.userData={kind:'well'}; S.buildings.well=wg; })();
    if(!isRock){ _addClouds(scene); tumbleweed(scene); }
    if(!isRock&&!isGem) _buildNightWorld(scene, half);
    S.buildings.portal    = portalMesh(scene, -(half+14), half+6);
    S.buildings.gemportal = gemPortalMesh(scene, -(half+14), half+13); // Crystal Cavern entrance beside rock mine
    S.buildings.factoryportal = factoryPortalMesh(scene, 0, half+16); // Gem Bot Factory tunnel in the open ground behind the campfire, facing the camp (between the plot's headframe and processing-plant lots)
    _refreshFactoryPortal(); _checkFactory();
    _confirmAdmin();   // boards/labels reflect access (admins can enter every mine)
    _loadEconomy(); setTimeout(_loadCrew, 1500); setTimeout(function(){ if(S&&S.mineType==='sand') _applyCampDebits(); }, 1200);
    S.buildings.drill  = drillMesh(scene, half+5, -(half+4));
    S.buildings.sluice = sluiceMesh(scene, -(half+6.4), half+7.2);   // beside the well — the pump lifts well water
    S.buildings.facet  = facetMesh(scene, 3.4, -(half+8.6));
    S.buildings.jewelry = jewelryTableMesh(scene, 5.8, -(half+8.6));  // jewelry crafting table beside faceting machine
    S.workAnchors={
      mine:{x:0,z:0,face:Math.PI},
      facet:{x:4.32,z:-(half+8.68),face:-Math.PI/2},
      jewelry:{x:6.82,z:-(half+8.62),face:-Math.PI/2},
      drill:{x:half+5.95,z:-(half+4)+1.32,face:Math.PI},   // in front of the lever (not inside the boiler), facing it
      sluice:{x:-(half+7.3),z:half+8.0,face:0.7},
      winch:{x:-(half+12.0),z:half+6.7,face:-Math.PI/2}
    };
    S.houseMeshes=[]; for(var hi=0;hi<S.houses;hi++) S.houseMeshes.push(cabinMesh(scene, -(half+5)-hi*4.6, -(half+17), hi)); // bunkhouses & tepees behind the train tracks (matches _bunkhousePos)
    if(isRock && S.tracks) layTrackVisual(scene, half);
    if(isRock){ for(var rk=0;rk<8;rk++){ var ra=rk*0.83, rd=half+3+((rk*29)%9); scene.add(mesh(new THREE.DodecahedronGeometry(0.5+((rk*13)%10)*0.08,0),0x7a736a,Math.cos(ra)*rd,0.35,Math.sin(ra)*rd)); } }

    // Spawn accumulated drill ore nuggets near the drill station for collection
    _spawnDrillOreNuggets();

    // Drone helipad (sand mine only) — always rendered, ghost until purchased
    if(!isRock && !isGem){ _buildHelipadPad(scene, half); }
    // Ambient hybrid survey rover — only launched once helipad is owned
    if(!isRock && !isGem && S.helipadOwned){ _buildHybridDroneMesh(scene, half); }

    // Build mine drone fleet (all mine types)
    _buildMineDroneFleet(scene, half); setTimeout(_syncMineDrones, 2500);   // the server's fleet (drones bought on the map too)

    S.gridInfo={GRID:GRID,CELL:CELL,half:half}; S.raycaster=new THREE.Raycaster();
    setupJoystick(); setupPointer(); onResize();
    // Initialise camera transform now so the very first rendered frame is correct.
    // (loop() also does this every frame, but only runs on the next animation tick.)
    S._euler = new THREE.Euler(S.pitch, S.yaw, 0, 'YXZ');
    S.camera.quaternion.setFromEuler(S._euler);
    var ip = S.miner.position;
    S.camera.position.set(ip.x, ip.y + 1.55, ip.z);
  }

  /* ── Mine Drone Fleet ─────────────────────────────────────────────────────────
   * Factory for buildable mine drones that collect ore from the drill and bank,
   * and fly out-of-scene to remote-mine distant mountains and streams.
   *
   * AI phases:
   *   dock           – resting on the landing pad; waiting for cycle start
   *   fly_to_drill   – flying to the drill station to collect ore
   *   collect_ore    – hovering at drill; harvesting ore from S.drillOre
   *   fly_to_bank    – flying to the bank building to deposit
   *   deposit        – landing at bank; crediting vault + calling /mine-drone/deposit
   *   fly_out_of_scene – exiting scene boundary (drone shrinks to simulate distance)
   *   remote_mine    – timer counts down while drone mines off-screen
   *   fly_in_from_edge – re-entering scene from a random edge with full cargo
   */

  /** Build a single mine drone mesh and return it.  Offset by slotIndex so
   *  multiple drones don't occupy the same position on the dock pad. */
  function _buildMineDroneMesh(scene, half, slotIndex, droneDef) {
    var THREE = S.THREE;
    var dg = new THREE.Group();
    var tri = null;
    if (droneDef.id === 'tr3b_astra') {
      tri = _tr3bBody(THREE, dg);
      var rotors = tri.rotors, sprockets = [], probeGroup = null, camGimbal = null, led = tri.led, ledMat = tri.ledMat, cargoBay = null, cargoBayMat = null, droneLight = tri.light;
    } else {
    // ─ Elongated fuselage with rounded dome caps (capsule silhouette) ────────
    var bodyMat = new THREE.MeshStandardMaterial({ color: 0x1c2840, roughness: 0.5, metalness: 0.8 });
    var body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.62), bodyMat);
    body.position.y = 0.06;
    body.castShadow = true;
    dg.add(body);
    // Rounded dome caps on front and rear to give a futuristic capsule silhouette
    var frontDome = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), bodyMat);
    frontDome.position.set(0, 0.06, 0.31); dg.add(frontDome);
    var rearDome = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), bodyMat);
    rearDome.position.set(0, 0.06, -0.31); dg.add(rearDome);

    // Glowing cargo bay indicator on belly of fuselage (orange = loaded, blue = empty)
    var cargoBayMat = new THREE.MeshStandardMaterial({ color: 0x0044ff, emissive: 0x001166, emissiveIntensity: 1.5, roughness: 0.2 });
    var cargoBay = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.44), cargoBayMat);
    cargoBay.position.set(0, -0.14, 0);
    dg.add(cargoBay);

    // ─ H-frame: center crossbar + two side rails running front-to-back ──────
    var armMat = new THREE.MeshStandardMaterial({ color: 0x151e2c, roughness: 0.7, metalness: 0.5 });
    var rotorMat = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.3, metalness: 0.2, transparent: true, opacity: 0.42 });
    var rotors = [];
    var armY = 0.10;
    var SX = 0.68;   // left-right offset of side rails
    var propZ = 0.42; // front-back offset of props — moved inward so discs (r=0.28) clear tread ends (TL=1.20)
    var treadZ = 1.20; // front-back half-length of tread oval (>propZ so props fit inside)
    // Crossbar of H (horizontal stroke connecting left and right rails)
    var crossBar = new THREE.Mesh(new THREE.BoxGeometry(SX * 2 + 0.08, 0.048, 0.060), armMat);
    crossBar.position.set(0, armY, 0);
    dg.add(crossBar);
    // Left and right side rails (vertical strokes of H)
    [-SX, SX].forEach(function (sx) {
      var rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.048, propZ * 2 + 0.08), armMat);
      rail.position.set(sx, armY, 0);
      dg.add(rail);
    });
    // Props sit at the four H-frame corners, inside the tread loops
    [[SX, propZ], [-SX, propZ], [SX, -propZ], [-SX, -propZ]].forEach(function (cp) {
      var rDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.025, 14), rotorMat);
      rDisc.position.set(cp[0], armY + 0.04, cp[1]);
      dg.add(rDisc);
      rotors.push(rDisc);
    });

    // ─ Tank treads: chain-of-track-pad links in an oval loop (bigger, encloses props) ──
    var trackMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 1, metalness: 0 });
    var cleatMat = new THREE.MeshStandardMaterial({ color: 0x2e2e2e, roughness: 0.85, metalness: 0.05 });
    var gearMat = new THREE.MeshStandardMaterial({ color: 0x4a5a6a, roughness: 0.5, metalness: 0.75 });
    var sprockets = [];
    // Tread oval: TL=half-length in Z, TH=half-height in Y, TW=track width in X
    var TL = 1.20, TH = 0.34, TW = 0.26, N_pads = 32;
    [-SX, SX].forEach(function (sx) {
      // Build N_pads individual track-pad links around an ellipse in the ZY plane
      for (var i = 0; i < N_pads; i++) {
        var theta = (i / N_pads) * Math.PI * 2;
        var theta_next = ((i + 1) / N_pads) * Math.PI * 2;
        var pz = TL * Math.cos(theta);
        var py = TH * Math.sin(theta);
        // Outward ellipse normal in world (Y, Z): gradient of z²/TL² + y²/TH² = 1
        var nY = TL * Math.sin(theta);
        var nZ = TH * Math.cos(theta);
        var nLen = Math.sqrt(nY * nY + nZ * nZ);
        nY /= nLen; nZ /= nLen;
        // Tangent direction (90° CCW from outward normal in YZ)
        var tY = -nZ, tZ = nY;
        // Pad length = chord to next sample × 0.80 (leaves visible gap between links)
        var dz = TL * Math.cos(theta_next) - pz;
        var dy = TH * Math.sin(theta_next) - py;
        var padLen = Math.max(0.055, Math.sqrt(dz * dz + dy * dy) * 0.80);
        var pad = new THREE.Mesh(new THREE.BoxGeometry(TW, 0.052, padLen), trackMat);
        pad.position.set(sx, py, pz);
        // Rotation matrix: local X=axle(world X), local Y=outward normal, local Z=tangent
        var m = new THREE.Matrix4();
        m.set(1, 0, 0, 0,  0, nY, tY, 0,  0, nZ, tZ, 0,  0, 0, 0, 1);
        pad.setRotationFromMatrix(m);
        dg.add(pad);
        // Raised grouser bar (grip ridge on outer face of each track link)
        var grouser = new THREE.Mesh(new THREE.BoxGeometry(TW * 0.82, 0.020, 0.016), cleatMat);
        var gOff = 0.026 + 0.010; // half pad thickness + half grouser height
        grouser.position.set(sx, py + nY * gOff, pz + nZ * gOff);
        grouser.setRotationFromMatrix(m);
        dg.add(grouser);
      }
      // Front and rear drive sprockets (cylinders with axle along X, at ≈ propZ positions)
      [-TL + 0.14, TL - 0.14].forEach(function (gz) {
        var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, TW, 10), gearMat);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(sx, 0.0, gz);
        dg.add(hub);
        var teeth = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, TW * 0.65, 10), gearMat);
        teeth.rotation.z = Math.PI / 2;
        teeth.position.set(sx, 0.0, gz);
        dg.add(teeth);
        sprockets.push(hub);
      });
      // Middle idler roller keeps track tensioned
      var idler = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, TW, 8), gearMat);
      idler.rotation.z = Math.PI / 2;
      idler.position.set(sx, 0.0, 0);
      dg.add(idler);
      sprockets.push(idler);
    });

    // ─ Drill probe (retractable screw, extends when collecting ore) ──────────
    var probeGroup = new THREE.Group();
    probeGroup.position.set(0, -0.21, 0);
    dg.add(probeGroup);
    var probeMat = new THREE.MeshStandardMaterial({ color: 0xc8aa60, roughness: 0.4, metalness: 0.8 });
    var probeShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.055, 0.50, 8), probeMat);
    probeShaft.position.y = -0.25;
    probeGroup.add(probeShaft);
    var probeTip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 8), probeMat);
    probeTip.rotation.x = Math.PI;
    probeTip.position.y = -0.58;
    probeGroup.add(probeTip);
    // Screw collar ring (decorative flute detail)
    var probeCollar = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.018, 5, 10), probeMat);
    probeCollar.position.y = -0.33;
    probeGroup.add(probeCollar);

    // ─ Camera gimbal on front face of fuselage (tilts during flight) ─────────
    var camGimbal = new THREE.Group();
    camGimbal.position.set(0.23, 0.06, 0);
    dg.add(camGimbal);
    var camHousingMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.3, metalness: 0.6 });
    camGimbal.add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.08), camHousingMat));
    var camLensMat = new THREE.MeshStandardMaterial({ color: 0x1133aa, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.88, emissive: 0x001155, emissiveIntensity: 0.5 });
    var camLens = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.022, 0.04, 8), camLensMat);
    camLens.rotation.z = Math.PI / 2;
    camLens.position.x = 0.055;
    camGimbal.add(camLens);

    // ─ Status LED (cyan = flying, orange = loaded, green = depositing) ────────
    var ledMat = new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x00ffff, emissiveIntensity: 2.2, roughness: 0.2 });
    var led = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), ledMat);
    led.position.set(0, 0.28, 0); // top of fuselage cube
    dg.add(led);

    // ─ Point light ────────────────────────────────────────────────────────────
    var droneLight = new THREE.PointLight(0x22aaff, 1.4, 6);
    droneLight.position.y = -0.35;
    dg.add(droneLight);
    }

    // Dock pad — offset per slotIndex so drones park side-by-side
    var dockX = half + 16;                          // drone pads in a column behind the helipad
    var dockZ = -(half + 8) - slotIndex * 3.2;
    var dockMat = new THREE.MeshStandardMaterial({ color: 0x1a2840, roughness: 0.6, metalness: 0.5 });
    var dockRing = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.06, 16), dockMat);
    dockRing.position.set(dockX, 0.04, dockZ);
    scene.add(dockRing);
    var hMat = new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x00ffff, emissiveIntensity: 0.5 });
    [-0.38, 0.38].forEach(function (ox) {
      var bar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.62), hMat);
      bar.position.set(dockX + ox, 0.08, dockZ);
      scene.add(bar);
    });
    var cross = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.035, 0.09), hMat);
    cross.position.set(dockX, 0.08, dockZ);
    scene.add(cross);

    // Place drone at dock
    dg.position.set(dockX, 2.8, dockZ);
    scene.add(dg);

    // Compute effective stats from upgrades
    var upgrades = droneDef.upgrades || {};
    var playerUpgrades = [];
    var mineDroneData = (S.mineDrones || []).find(function (d) { return d.droneId === droneDef.id && d.slotIndex === slotIndex; });
    if (mineDroneData) playerUpgrades = mineDroneData.appliedUpgrades || [];

    var effectiveCycleMs = droneDef.cycleMs;
    if (playerUpgrades.indexOf('prop') !== -1 && upgrades.prop) effectiveCycleMs *= upgrades.prop.cycleMsMult;

    var effectiveCapacity = droneDef.oreCapacity;
    if (playerUpgrades.indexOf('body_cavity') !== -1 && upgrades.body_cavity) effectiveCapacity += upgrades.body_cavity.oreCapacityBonus;

    var effectiveRemoteYield = droneDef.remoteMineYield;
    if (playerUpgrades.indexOf('scanner') !== -1 && upgrades.scanner) effectiveRemoteYield = Math.round(effectiveRemoteYield * upgrades.scanner.remoteMineYieldMult);

    return {
      group: dg,
      rotors: rotors,
      sprockets: sprockets,
      probeGroup: probeGroup,
      camGimbal: camGimbal,
      led: led,
      ledMat: ledMat,
      cargoBay: cargoBay,
      cargoBayMat: cargoBayMat,
      droneLight: droneLight,
      tri: tri,
      dock: { x: dockX, y: 0.26, z: dockZ },
      def: droneDef,
      slotIndex: slotIndex,
      ai: {
        state: 'dock',
        timer: 8 + slotIndex * 12,  // stagger initial start so drones don't all move at once
        cargoCount: 0,
        cargoYield: 0,
        remoteDone: false,
        edgeEntry: null,
        cruiseY: 2.8,
      },
      effectiveCycleMs: effectiveCycleMs,
      effectiveCapacity: effectiveCapacity,
      effectiveRemoteYield: effectiveRemoteYield,
      depositPending: false,
    };
  }

  /** 🛸 TR-3B Astra: a flat black equilateral triangle with a glowing plasma ring underneath and a light at each
   *  corner — the "black triangle" of a thousand sightings. Returns the parts the drone AI animates. */
  function _tr3bBody(THREE, dg) {
    var hullMat = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.35, metalness: 0.9 });
    var trimMat = new THREE.MeshStandardMaterial({ color: 0x1b1e26, roughness: 0.5, metalness: 0.8 });
    // triangular hull: a 3-sided prism, slightly tapered, lying flat
    var hull = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.55, 0.26, 3, 1), hullMat);
    hull.rotation.y = Math.PI / 6; hull.castShadow = true; dg.add(hull);
    var deck = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.1, 0.12, 3, 1), trimMat);
    deck.rotation.y = Math.PI / 6; deck.position.y = 0.18; dg.add(deck);
    // canopy blister
    var canopy = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x0a0d14, roughness: 0.15, metalness: 0.6, emissive: 0x061020, emissiveIntensity: 0.5 }));
    canopy.scale.set(1, 0.55, 1);
    canopy.position.y = 0.24; dg.add(canopy);
    // corner lights (white-amber, blinking) — at the three vertices of the hull
    var corners = [];
    for (var i = 0; i < 3; i++) {
      var a = Math.PI / 6 + i * Math.PI * 2 / 3, R = 1.36;   // the hull's vertices (prism rotated by π/6)
      var cm = new THREE.MeshStandardMaterial({ color: 0xfff1c0, emissive: 0xffe08a, emissiveIntensity: 2.4, roughness: 0.2 });
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), cm);
      bulb.position.set(Math.sin(a) * R, -0.15, Math.cos(a) * R); dg.add(bulb);
      var pl = new THREE.PointLight(0xffe2a0, 0.9, 5); pl.position.copy(bulb.position); pl.position.y -= 0.2; dg.add(pl);
      corners.push({ mat: cm, light: pl, phase: i * 2.1 });
    }
    // plasma ring + core underneath (spins = the "rotor" the AI animates)
    var coreMat = new THREE.MeshStandardMaterial({ color: 0xff3a1a, emissive: 0xff2200, emissiveIntensity: 2.2, roughness: 0.3, transparent: true, opacity: 0.95 });
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.07, 10, 36), coreMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.16; dg.add(ring);
    var core = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 24), new THREE.MeshStandardMaterial({ color: 0xff7a3a, emissive: 0xff4a10, emissiveIntensity: 2.8, roughness: 0.2 }));
    core.position.y = -0.17; dg.add(core);
    var spinner = new THREE.Group(); spinner.position.y = -0.16; dg.add(spinner);
    for (var k = 0; k < 6; k++) { var seg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.22), coreMat); var an = k * Math.PI / 3; seg.position.set(Math.sin(an) * 0.46, 0, Math.cos(an) * 0.46); seg.rotation.y = an; spinner.add(seg); }
    // a faint anti-gravity glow cone under the craft
    var glow = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.6, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0.10, depthWrite: false, side: THREE.DoubleSide }));
    glow.position.y = -0.98; dg.add(glow);
    var ledMat = new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x00ffff, emissiveIntensity: 2.2, roughness: 0.2 });
    var led = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), ledMat); led.position.set(0, 0.42, 0); dg.add(led);
    var light = new THREE.PointLight(0xff5a2a, 1.6, 7); light.position.y = -0.5; dg.add(light);
    dg.scale.setScalar(1.15);
    return { rotors: [spinner], led: led, ledMat: ledMat, light: light, core: core, coreMat: coreMat, glow: glow, corners: corners, hull: hull };
  }
  function _tr3bTick(dr, now, isFlying) {
    var T = dr.tri; if (!T) return;
    var t = now * 0.001;
    T.coreMat.emissiveIntensity = 1.8 + Math.sin(t * 4.2) * 0.7;
    T.glow.material.opacity = (isFlying ? 0.16 : 0.07) + Math.sin(t * 3) * 0.03;
    T.corners.forEach(function (c) { var on = (Math.sin(t * 2.6 + c.phase) > -0.2); c.mat.emissiveIntensity = on ? 2.6 : 0.4; c.light.intensity = on ? 0.9 : 0.1; });
    // silent hover: a slow bob and a gentle bank, never quite still
    if (T.hull) { dr.group.rotation.z = Math.sin(t * 0.9) * 0.05; }
  }

  /* Mine drones talk to game-api (signed-in) — the old 'clark-fork-game/…' edge paths didn't exist, so buying,
     upgrading and deploying from the helipad silently failed. */
  function _gapi(){ return global.cfgGame && global.cfgGame._api; }
  var MINE_DRONE_MAX_PER_TYPE = 3;
  /** The server's fleet is the one truth (drones bought on the 2D map show up here too). */
  function _syncMineDrones(){
    var api=_gapi(), pl=S&&S.plot&&S.plot.player; if(!api||!pl||!pl.userId) return Promise.resolve(null);
    return api.get('/mine-drones?userId='+encodeURIComponent(pl.userId)).then(function(d){
      if(!S||!d||!d.ok) return d; var srv=d.owned||[], local=S.mineDrones||[];
      S._tr3bUnlocked=(d.catalog||[]).some(function(c){ return c.id==='tr3b_astra'; });   // 🛸 only listed for Area 51 owners
      S.mineDrones=srv.map(function(x){ var l=local.find(function(y){ return y.droneId===x.droneId&&y.slotIndex===x.slotIndex; }); return Object.assign({}, x, l&&l.deployed!=null&&x.deployed==null?{deployed:l.deployed}:{}); });
      // spawn drones that are deployed on the server but not flying here yet
      var half=S.gridInfo?S.gridInfo.half:8; S._droneFleet=S._droneFleet||[];
      S.mineDrones.forEach(function(x){ if(!x.deployed) return; if(S._droneFleet.some(function(f){ return f.def.id===x.droneId&&f.slotIndex===x.slotIndex; })) return; var def=MINE_DRONE_CATALOG[x.droneId]; if(def) S._droneFleet.push(_buildMineDroneMesh(S.scene, half, x.slotIndex||0, def)); });
      persist(); return d;
    }).catch(function(){ return null; });
  }

  /** One prospecting run: roll the plot's rock-ore table `capacity` times into the bank vault. */
  function _droneProspect(dr){
    var out={}; if(!S||!S.profile) return out;
    var hasRock=(S.rockReserve||0)>0, n=Math.max(1, Math.round((dr.effectiveCapacity||3)*(hasRock?1:0.5)));
    var rr=mulberry32(hashSeed('drone|'+S.profile.plotId+'|'+dr.def.id+'|'+dr.slotIndex+'|'+Math.floor(Date.now()/1000)));
    S.vault=S.vault||{};
    for(var i=0;i<n;i++){ var m=rollDig(S.profile, 5+rr()*7*(dr.effectiveRemoteYield>(dr.def.remoteMineYield||0)?1.3:1), rr); if(hasRock) S.rockReserve=Math.max(0,(S.rockReserve||0)-1);
      if(m && m.id!=='gravel'){ S.vault[m.id]=(S.vault[m.id]||0)+1; out[m.id]=(out[m.id]||0)+1; } }
    persist(); return out;
  }

  /** Initialise the mine drone fleet from S.mineDrones player data. */
  function _buildMineDroneFleet(scene, half) {
    if (!S.mineDrones || S.mineDrones.length === 0) return;
    S._droneFleet = [];
    S.mineDrones.forEach(function (d) {
      if (!d.deployed) return; // only spawn deployed drones
      var def = MINE_DRONE_CATALOG[d.droneId];
      if (!def) return;
      var droneObj = _buildMineDroneMesh(scene, half, d.slotIndex || 0, def);
      S._droneFleet.push(droneObj);
    });
    // Show HUD badge if there are deployed drones
    if (S._droneFleet.length > 0 && S.el && S.el.droneFleetBadge) {
      S.el.droneFleetBadge.style.display = 'flex';
    }
  }

  /** Waypoints over a mountain behind one of the mine entrances to a spot hidden behind it (or the reverse for the
      trip home). Falls back to a far point beyond the camp when there's no mountain. */
  function _droneHillRoute(half, back, which){
    var B=S.buildings||{}, hills=['portal','gemportal'].filter(function(k){ return B[k]; }), k=which||hills[Math.floor(Math.random()*hills.length)], g=B[k];
    var r;
    if(g){ var over=_bLocal(g,(Math.random()-0.5)*3,-6), crest=_bLocal(g,(Math.random()-0.5)*3,-9.5), hide=_bLocal(g,(Math.random()-0.5)*4,-16);
      r=[{x:over.x,y:7.5,z:over.z},{x:crest.x,y:6.5,z:crest.z},{x:hide.x,y:0.6,z:hide.z}]; }
    else { var ang=Math.random()*Math.PI*2, far=half*7; r=[{x:Math.cos(ang)*half*2.5,y:7,z:Math.sin(ang)*half*2.5},{x:Math.cos(ang)*far,y:7,z:Math.sin(ang)*far}]; }
    if(back) r=r.slice().reverse();
    r.hill=k; return r;
  }
  /** Fly along ai.route at a steady speed; true once the last waypoint is reached. */
  function _droneFollowRoute(dg, ai, dt, speed){
    var p=dg.position, R=ai.route; if(!R||!R.length) return true;
    if(R.hill) ai.routeHill=R.hill;
    var w=R[0], dx=w.x-p.x, dy=w.y-p.y, dz=w.z-p.z, d=Math.sqrt(dx*dx+dy*dy+dz*dz), st=Math.min(d, dt*speed);
    if(d>0.001){ p.x+=dx/d*st; p.y+=dy/d*st; p.z+=dz/d*st; }
    if(Math.abs(dx)+Math.abs(dz)>0.01) dg.rotation.y=Math.atan2(dx,dz);
    if(d<0.25){ var hill=R.hill; ai.route=R.slice(1); if(hill) ai.route.hill=hill; return ai.route.length===0; }
    return false;
  }
  /** Advance all mine drone AI instances one frame. */
  function _mineDroneFleetTick(now, dt) {
    if (!S._droneFleet || S._droneFleet.length === 0) return;
    var half = S.gridInfo ? S.gridInfo.half : 8;
    S._droneFleet.forEach(function (dr) {
      _mineDroneTick(dr, now, dt, half);
    });
    // Update Drone Fleet HUD badge
    _updateDroneFleetHUD();
  }

  function _mineDroneTick(dr, now, dt, half) {
    var dg = dr.group;
    if (!dg) return;
    var ai = dr.ai;
    var p = dg.position;

    // Spinning rotors (fast when flying, slow when docked)
    var isFlying = (ai.state === 'fly_to_drill' || ai.state === 'fly_to_bank' || ai.state === 'fly_out_of_scene' || ai.state === 'fly_in_from_edge');
    var rotorSpd = isFlying ? dt * 20 : dt * 2;
    dr.rotors.forEach(function (r, i) { r.rotation.y += (i % 2 === 0 ? 1 : -1) * rotorSpd; });
    if (dr.tri) _tr3bTick(dr, now, isFlying);

    // Spin tread sprockets when touching down to collect or deposit
    var isGrounding = (ai.state === 'collect_ore' || ai.state === 'deposit');
    if (dr.sprockets) dr.sprockets.forEach(function (sp) { sp.rotation.x += isGrounding ? (dt * 10) : 0; });

    // Extend drill probe downward when collecting ore; fold up while flying (landing gear)
    if (dr.probeGroup) {
      var probeTargetY = isFlying ? 0.20 : ((ai.state === 'collect_ore') ? -0.30 : 0);
      dr.probeGroup.position.y += (probeTargetY - dr.probeGroup.position.y) * Math.min(1, dt * 2.5);
    }

    // Camera gimbal tilts toward ground during flight and down at collection site
    if (dr.camGimbal) {
      var camTgt = 0;
      if (isFlying) camTgt = -0.22;
      else if (ai.state === 'collect_ore') camTgt = -0.65;
      else if (ai.state === 'deposit') camTgt = -0.45;
      dr.camGimbal.rotation.x += (camTgt - dr.camGimbal.rotation.x) * Math.min(1, dt * 2.5);
    }

    // LED color: cyan = flying/dock, orange = loaded cargo, green = depositing
    if (dr.ledMat) {
      if (ai.state === 'deposit') { dr.ledMat.emissive.set(0x00ff44); dr.ledMat.color.set(0x00ff44); }
      else if (ai.cargoCount > 0) { dr.ledMat.emissive.set(0xff8800); dr.ledMat.color.set(0xff8800); }
      else { dr.ledMat.emissive.set(0x00ccff); dr.ledMat.color.set(0x00ccff); }
      dr.ledMat.emissiveIntensity = 2.0 + Math.sin(now * 0.013) * 0.6;
    }
    // Cargo bay glow (orange when loaded)
    if (dr.cargoBayMat) {
      if (ai.cargoCount > 0 || ai.state === 'remote_mine' || ai.state === 'fly_in_from_edge') {
        dr.cargoBayMat.emissive.set(0xff6600); dr.cargoBayMat.color.set(0xff4400); dr.cargoBayMat.emissiveIntensity = 1.8 + Math.sin(now * 0.018) * 0.5;
      } else {
        dr.cargoBayMat.emissive.set(0x001166); dr.cargoBayMat.color.set(0x0044ff); dr.cargoBayMat.emissiveIntensity = 0.8;
      }
    }
    if (dr.droneLight) dr.droneLight.intensity = isFlying ? (1.2 + Math.sin(now * 0.016) * 0.4) : 0.25;

    switch (ai.state) {
      case 'dock':
        // Idle on pad — gentle hover
        p.y = dr.dock.y + Math.sin(now * 0.008) * 0.04;
        ai.timer -= dt;
        if (ai.timer <= 0) {
          // While the sand pit still has ore, drones work the camp (ferry drill ore to the bank).
          // Once the sand pit is mined out they lift off from the helipad and fly beyond the claim
          // to prospect remote ground — that's where camp income comes from after the pit is gone.
          if ((S.reserve || 0) <= 0 && (dr.slotIndex > 0 || countMap(S.drillOre || {}) === 0)) {
            ai.state = 'fly_out_of_scene';
            ai.edgeTarget = null;
          } else {
            ai.state = 'fly_to_drill';
          }
          ai.timer = 0;
        }
        break;

      case 'fly_to_drill': {
        // Fly to the drill station position
        // Ryan 2026-10-13: drones mine INSIDE the sand pit (a random patch each trip); they only stop at the drill
        // when it has ore waiting. When the pit is worked out they head for the hills (fly_out_of_scene).
        if (!ai.pitT) { var hasDrillOre = countMap(S.drillOre || {}) > 0, ang = Math.random() * Math.PI * 2, rr0 = Math.random() * half * 0.55;
          ai.pitT = (!hasDrillOre && (S.reserve || 0) > 0) ? { x: Math.cos(ang) * rr0, z: Math.sin(ang) * rr0, pit: true } : null;
          if (!ai.pitT) { var dp0 = S.buildings && S.buildings.drill ? S.buildings.drill.position : { x: half + 5, z: -(half + 4) }; ai.pitT = { x: dp0.x, z: dp0.z - 1.5, pit: false }; } }
        var tx = ai.pitT.x, ty = ai.cruiseY, tz = ai.pitT.z;
        p.x += (tx - p.x) * Math.min(1, dt * 1.6);
        p.y += (ty - p.y) * Math.min(1, dt * 2);
        p.z += (tz - p.z) * Math.min(1, dt * 1.6);
        dg.rotation.y = Math.atan2(tx - p.x + 0.001, tz - p.z + 0.001);
        dg.rotation.z = 0;
        if (Math.hypot(p.x - tx, p.z - tz) < 1.2) {
          ai.state = 'collect_ore'; ai.digPit = !!ai.pitT.pit; ai.pitT = null;
          ai.timer = ai.digPit ? 6.0 : 4.0; // land and dig in the pit, or hover over the drill
        }
        break;
      }

      case 'collect_ore':
        // Hover and descend slightly over drill; collect from S.drillOre
        p.y += ((ai.digPit ? terrainHeightAt(p.x, p.z) + 0.35 : 0.9) - p.y) * Math.min(1, dt * 1.5);
        dg.rotation.z = 0;
        ai.timer -= dt;
        if (ai.timer <= 0) {
          // Harvest ore proportional to oreCapacity
          var harvested = 0;
          var drillOre = S.drillOre || {};
          var oreIds = Object.keys(drillOre);
          if (oreIds.length > 0) {
            var toTake = Math.min(dr.effectiveCapacity, oreIds.reduce(function (s, k) { return s + drillOre[k]; }, 0));
            for (var oi = 0; oi < oreIds.length && harvested < toTake; oi++) {
              var take = Math.min(drillOre[oreIds[oi]], toTake - harvested);
              S.vault[oreIds[oi]] = (S.vault[oreIds[oi]] || 0) + take; ai.cargoVal = (ai.cargoVal || 0) + oreValueOf(oreIds[oi], take);
              drillOre[oreIds[oi]] -= take;
              if (drillOre[oreIds[oi]] <= 0) delete drillOre[oreIds[oi]];
              harvested += take;
            }
            ai.cargoCount = harvested;
            if (harvested > 0) S.hud.msg('🤖 ' + dr.def.name + ' collected ' + harvested + ' ore from drill');
          }
          if (!harvested && (S.reserve || 0) > 0 && S.profile) {   // dig the sand pit itself
            var nDig = Math.max(1, Math.min(S.reserve, Math.round(dr.effectiveCapacity || 3))), rrD = mulberry32(hashSeed('pit|' + S.profile.plotId + '|' + dr.def.id + '|' + dr.slotIndex + '|' + Math.floor(Date.now() / 1000)));
            S.vault = S.vault || {};
            for (var di2 = 0; di2 < nDig; di2++) { var md = rollDig(S.profile, 5 + rrD() * 6, rrD); S.reserve = Math.max(0, (S.reserve || 0) - 1); if (md && md.id !== 'gravel') { S.vault[md.id] = (S.vault[md.id] || 0) + 1; harvested++; ai.cargoVal = (ai.cargoVal || 0) + oreValueOf(md.id, 1); } }
            ai.cargoCount = harvested; if (harvested > 0) S.hud.msg('🤖 ' + dr.def.name + ' dug ' + harvested + ' ore out of the sand pit');
          }
          ai.state = 'fly_to_bank';
        }
        break;

      case 'fly_to_bank': {
        // Fly to bank building
        var _rf = _bankRoofPos();
        var bx = _rf.x, by = Math.max(ai.cruiseY, _rf.y + 1.5), bz = _rf.z;
        p.x += (bx - p.x) * Math.min(1, dt * 1.5);
        p.y += (by - p.y) * Math.min(1, dt * 2);
        p.z += (bz - p.z) * Math.min(1, dt * 1.5);
        dg.rotation.y = Math.atan2(bx - p.x + 0.001, bz - p.z + 0.001);
        if (Math.hypot(p.x - bx, p.z - bz) < 1.2) {
          ai.state = 'deposit';
          ai.timer = 3.0;
        }
        break;
      }

      case 'deposit':
        // Land near bank and deposit cargo
        p.y += (_bankRoofPos().y - p.y) * Math.min(1, dt * 1.2);   // settle on the bank roof
        ai.timer -= dt;
        if (ai.timer <= 0 && !dr.depositPending) {
          dr.depositPending = true;
          // Drones are HAULERS & PROSPECTORS, not workers: the ore they carried is already in the bank vault
          // (real minerals you sell, smelt, ship or use in the camp). Each trip only burns a little Energy as fuel.
          var oreDeposited = ai.cargoCount; // save before zeroing
          var arayaCycleCost = oreDeposited > 0 ? Math.min(dr.def.arayaCostPerCycle || 0, Math.floor((ai.cargoVal || 0) * COST_SHARE_MAX)) : 0; ai.cargoVal = 0;
          if (arayaCycleCost) { _localEnergy -= arayaCycleCost; _tmBk('Mine drone fuel', -arayaCycleCost); }
          if (oreDeposited > 0) S.hud.msg('🤖 ' + dr.def.name + ' hauled ' + oreDeposited + ' ore into the bank vault (⚡-' + arayaCycleCost + ' fuel)');
          ai.cargoCount = 0;
          var _ga = _gapi(), plotPlayer = S.plot && S.plot.player;
          if (_ga && plotPlayer && plotPlayer.userId && oreDeposited > 0) _ga.post('/mine-drone/deposit', { userId: plotPlayer.userId, droneId: dr.def.id, slotIndex: dr.slotIndex, oreCount: oreDeposited }).catch(function () {});
          dr.depositPending = false;
          ai.state = (S.reserve || 0) <= 0 ? 'fly_out_of_scene' : 'dock';   // beyond the claim only once the sand pit is mined out
          ai.timer = (S.reserve || 0) <= 0 ? 0 : 6;
          persist();
        }
        break;

      case 'fly_out_of_scene': {
        // (Ryan 2026-10-15) Out to the distant land: climb over the mountain behind a mine entrance, drop down behind
        // it and vanish — never hover in sight. The trip is a list of waypoints; the last one is hidden behind the hill.
        if (!ai.route) ai.route = _droneHillRoute(half, false);
        if (_droneFollowRoute(dg, ai, dt, 3.2)) {
          dg.visible = false;                         // out of sight behind the mountain
          ai.state = 'remote_mine';
          ai.timer = dr.def.remoteMineMs / 1000;
          ai.returnRoute = _droneHillRoute(half, true, ai.routeHill);
          ai.route = null;
        }
        break;
      }

      case 'remote_mine':
        // mining the far ground, out of sight
        dg.visible = false;
        ai.timer -= dt;
        if (ai.timer <= 0) {
          ai.cargoYield = dr.effectiveRemoteYield;
          ai.state = 'fly_in_from_edge';
          ai.route = ai.returnRoute || _droneHillRoute(half, true); ai.returnRoute = null;
          var st0 = ai.route[0]; p.set(st0.x, st0.y, st0.z); ai.route = ai.route.slice(1);
          dg.scale.setScalar(1); dg.visible = true;   // starts behind the hill, so it rises into view over the ridge
        }
        break;

      case 'fly_in_from_edge': {
        // back over the ridge first, then straight home to the helipad
        dg.visible = true; dg.scale.setScalar(1);
        if (ai.route && ai.route.length) { if (_droneFollowRoute(dg, ai, dt, 3.2)) ai.route = null; break; }
        var dock = dr.dock;
        var ix = dock.x, iz = dock.z, iy = ai.cruiseY;
        var mvx = ix - p.x, mvz = iz - p.z, md = Math.hypot(mvx, mvz), stp = Math.min(md, dt * 3.2);
        if (md > 0.001) { p.x += mvx / md * stp; p.z += mvz / md * stp; }
        p.y += (iy - p.y) * Math.min(1, dt * 1.6);
        var distIn = Math.hypot(p.x - ix, p.z - iz);
        dg.rotation.y = Math.atan2(ix - p.x + 0.001, iz - p.z + 0.001);
        if (distIn < 1.5) {
          dg.scale.setScalar(1);
          // Credit remote mine earnings
          if (ai.cargoYield > 0) {
            // a prospecting run in the hills: real rock ore into the bank vault (the mountain's rock reserve first,
            // half as much once that is gone) — sell it, smelt it or ship it to the market like anything you dig
            var haul = _droneProspect(dr), got = Object.keys(haul).reduce(function (t, k) { return t + haul[k]; }, 0);
            var hv = Object.keys(haul).reduce(function (t, k) { return t + oreValueOf(k, haul[k]); }, 0), fuel = Math.min(dr.def.arayaCostPerCycle || 0, Math.floor(hv * COST_SHARE_MAX)); if (fuel) { _localEnergy -= fuel; _tmBk('Mine drone fuel', -fuel); }
            S.hud.msg('🤖 ' + dr.def.name + ' is back from the hills with ' + (got ? got + ' ore (' + Object.keys(haul).map(function (k) { return haul[k] + '× ' + ((CATALOG[k] && CATALOG[k].name) || k); }).join(', ') + ') in the bank vault' : 'nothing this time') + ' · ⚡-' + fuel + ' fuel');
          }
          ai.cargoYield = 0;
          ai.state = 'dock';
          ai.timer = 8; // brief dock rest before next collect cycle
          persist();
        }
        break;
      }
    }
  }

  /** Update the Drone Fleet HUD badge in the 3D mine overlay. */
  function _updateDroneFleetHUD() {
    var badgeEl = S.el && S.el.droneFleetBadge;
    if (!badgeEl) return;
    if (!S._droneFleet || S._droneFleet.length === 0) {
      badgeEl.style.display = 'none';
      return;
    }
    var active = S._droneFleet.length;
    var inFlight = S._droneFleet.filter(function (dr) { return dr.ai.state !== 'dock' && dr.ai.state !== 'remote_mine'; }).length;
    badgeEl.style.display = 'flex';
    var away = S._droneFleet.filter(function (dr) { return dr.ai.state === 'remote_mine'; }).length;
    badgeEl.textContent = '🤖 ' + active + (active !== 1 ? ' drones' : ' drone') + ' (' + inFlight + ' flying' + (away ? ' · ' + away + ' mining beyond the hills' : '') + ')';
    badgeEl.title = 'Drones that are mining beyond the hills are out of sight behind the mountains — they fly back over the ridge with their ore.';
  }

  /* ── Hybrid All-Terrain Drone (ambient 3D character) ──────────────────────────
   * Simulates the full fly → land → track → sample → return mission cycle.
   * Phases:
   *   fly_survey  – hovering at height 3, slowly orbiting the mine perimeter
   *   descend     – lowering toward a chosen ground sample site
   *   ground_taxi – crawling on rubber tracks across uneven terrain
   *   sampling    – stationary; probe extends into earth (soil core collection)
   *   ascend      – rising back to cruise altitude
   *   fly_return  – flying back to the lab dock near the bank
   *   dock        – brief docking pause; awards XP and shows a toast */

  /** Build the helipad landing pad (always visible in the sand mine — ghost wireframe until
   *  purchased, solid once S.helipadOwned is true).  Sets S._droneDock and registers the pad
   *  group in S.buildings.helipad so the nearBuilding proximity system can find it. */
  function _buildHelipadPad(scene, half){
    var THREE=S.THREE;
    var dockX=half+16, dockZ=-(half+3.9);   // behind the oil rig, right of the drill yard; drone pads continue in a column behind it
    S._droneDock={x:dockX,y:0.28,z:dockZ};

    // Build pad as a single group so raycasting and ghost/unghost work on it uniformly
    var padGrp=new THREE.Group();
    padGrp.position.set(dockX,0,dockZ);
    padGrp.userData={kind:'helipad'};

    var dockMat=new THREE.MeshStandardMaterial({color:0x1a2840,roughness:0.6,metalness:0.5});
    var dockRing=new THREE.Mesh(new THREE.CylinderGeometry(1.3,1.3,0.06,18),dockMat);
    dockRing.position.y=0.05; padGrp.add(dockRing);

    var hMat=new THREE.MeshStandardMaterial({color:0x00ffff,emissive:0x00ffff,emissiveIntensity:0.6});
    [-0.42,0.42].forEach(function(ox){
      var bar=new THREE.Mesh(new THREE.BoxGeometry(0.1,0.04,0.72),hMat);
      bar.position.set(ox,0.09,0); padGrp.add(bar);
    });
    var cross=new THREE.Mesh(new THREE.BoxGeometry(0.94,0.04,0.1),hMat);
    cross.position.y=0.09; padGrp.add(cross);

    scene.add(padGrp);
    S._helipadPadGroup=padGrp;
    S.buildings=S.buildings||{};
    S.buildings.helipad=padGrp;

    // Ghost wireframe when locked; solid when owned
    if(!S.helipadOwned) setGhost(padGrp,true);

    // Label floating above the pad
    var lbl=label(S.helipadOwned?'🚁 HELIPAD':'🚁 HELIPAD (locked)');
    lbl.position.set(dockX,2.5,dockZ); scene.add(lbl);
    S._helipadLabel=lbl;
  }

  function _buildHybridDroneMesh(scene, half){
    var THREE=S.THREE;
    var dg=new THREE.Group();

    // ─ Elongated fuselage with rounded dome caps (capsule silhouette) ────────
    var bodyMat=new THREE.MeshStandardMaterial({color:0x2a3040,roughness:0.5,metalness:0.7});
    var body=new THREE.Mesh(new THREE.BoxGeometry(0.42,0.38,0.62),bodyMat);
    body.position.y=0.06; body.castShadow=true; dg.add(body);
    // Rounded dome caps on front and rear to give a futuristic capsule silhouette
    var frontDome=new THREE.Mesh(new THREE.SphereGeometry(0.21,10,8),bodyMat);
    frontDome.position.set(0,0.06,0.31); dg.add(frontDome);
    var rearDome=new THREE.Mesh(new THREE.SphereGeometry(0.21,10,8),bodyMat);
    rearDome.position.set(0,0.06,-0.31); dg.add(rearDome);

    // ─ H-frame: center crossbar + two side rails running front-to-back ──────
    var armMat=new THREE.MeshStandardMaterial({color:0x1a2030,roughness:0.6,metalness:0.5});
    var rotorMat=new THREE.MeshStandardMaterial({color:0x000000,roughness:0.3,metalness:0.2,transparent:true,opacity:0.45});
    S._droneRotors=[];
    var armY=0.10;
    var SX=0.68;    // left-right offset of side rails / props
    var propZ=0.42; // front-back offset of props — moved inward so discs (r=0.28) clear tread ends (TL=1.20)
    var treadZ=1.20; // front-back half-length of tread oval (>propZ so props fit inside)
    // Crossbar of H (connects the two side rails through the fuselage)
    var crossBar=new THREE.Mesh(new THREE.BoxGeometry(SX*2+0.08,0.048,0.060),armMat);
    crossBar.position.set(0,armY,0); dg.add(crossBar);
    // Left and right side rails (the vertical strokes of H)
    [-SX,SX].forEach(function(sx){
      var rail=new THREE.Mesh(new THREE.BoxGeometry(0.055,0.048,propZ*2+0.08),armMat);
      rail.position.set(sx,armY,0); dg.add(rail);
    });
    // Props at the four H-frame corners, inside the tread loops
    [[SX,propZ],[-SX,propZ],[SX,-propZ],[-SX,-propZ]].forEach(function(cp){
      var rDisc=new THREE.Mesh(new THREE.CylinderGeometry(0.28,0.28,0.025,14),rotorMat);
      rDisc.position.set(cp[0],armY+0.04,cp[1]); dg.add(rDisc); S._droneRotors.push(rDisc);
    });

    // ─ Tank treads: chain-of-track-pad links in an oval loop (bigger, encloses props) ──
    var trackMat=new THREE.MeshStandardMaterial({color:0x1a1a1a,roughness:1,metalness:0});
    var cleatMat=new THREE.MeshStandardMaterial({color:0x2e2e2e,roughness:0.85,metalness:0.05});
    var gearMat=new THREE.MeshStandardMaterial({color:0x4a5a6a,roughness:0.5,metalness:0.75});
    S._droneTrackSprockets=[];
    S._droneTreadPads=[];   // per-pad refs for rolling animation
    S._droneTreadOffset=0;  // accumulated angular offset driven each frame
    var TL=1.20,TH=0.34,TW=0.26,N_pads=32;
    S._droneTL=TL; S._droneTH=TH; S._droneNPads=N_pads;
    [-SX,SX].forEach(function(sx){
      for(var i=0;i<N_pads;i++){
        var theta=(i/N_pads)*Math.PI*2;
        var theta_next=((i+1)/N_pads)*Math.PI*2;
        var pz=TL*Math.cos(theta), py=TH*Math.sin(theta);
        var nY=TL*Math.sin(theta), nZ=TH*Math.cos(theta);
        var nLen=Math.sqrt(nY*nY+nZ*nZ); nY/=nLen; nZ/=nLen;
        var tY=-nZ, tZ=nY;
        var dz=TL*Math.cos(theta_next)-pz, dy=TH*Math.sin(theta_next)-py;
        var padLen=Math.max(0.055,Math.sqrt(dz*dz+dy*dy)*0.80);
        var pad=new THREE.Mesh(new THREE.BoxGeometry(TW,0.052,padLen),trackMat);
        pad.position.set(sx,py,pz);
        var m=new THREE.Matrix4(); m.set(1,0,0,0, 0,nY,tY,0, 0,nZ,tZ,0, 0,0,0,1);
        pad.setRotationFromMatrix(m); dg.add(pad);
        var grouser=new THREE.Mesh(new THREE.BoxGeometry(TW*0.82,0.020,0.016),cleatMat);
        grouser.position.set(sx,py+nY*0.036,pz+nZ*0.036);
        grouser.setRotationFromMatrix(m); dg.add(grouser);
        // Store refs so _hybridDroneTick can roll the pads around the oval
        S._droneTreadPads.push({pad:pad,grouser:grouser,sx:sx,theta0:theta});
      }
      [-TL+0.14,TL-0.14].forEach(function(gz){
        var hub=new THREE.Mesh(new THREE.CylinderGeometry(0.105,0.105,TW,10),gearMat);
        hub.rotation.z=Math.PI/2; hub.position.set(sx,0.0,gz); dg.add(hub);
        var teeth=new THREE.Mesh(new THREE.CylinderGeometry(0.148,0.148,TW*0.65,10),gearMat);
        teeth.rotation.z=Math.PI/2; teeth.position.set(sx,0.0,gz); dg.add(teeth);
        S._droneTrackSprockets.push(hub);
      });
      var idler=new THREE.Mesh(new THREE.CylinderGeometry(0.078,0.078,TW,8),gearMat);
      idler.rotation.z=Math.PI/2; idler.position.set(sx,0.0,0); dg.add(idler);
      S._droneTrackSprockets.push(idler);
    });

    // ─ Soil-sample probe (retractable screw drill, centered below fuselage) ─
    var probeGroup=new THREE.Group(); probeGroup.position.set(0,-0.21,0); dg.add(probeGroup);
    var probeMat=new THREE.MeshStandardMaterial({color:0xc8aa60,roughness:0.4,metalness:0.8});
    var probeShaft=new THREE.Mesh(new THREE.CylinderGeometry(0.038,0.055,0.50,8),probeMat);
    probeShaft.position.y=-0.25; probeGroup.add(probeShaft);
    var probeTip=new THREE.Mesh(new THREE.ConeGeometry(0.055,0.16,8),probeMat);
    probeTip.rotation.x=Math.PI; probeTip.position.y=-0.58; probeGroup.add(probeTip);
    var probeCollar=new THREE.Mesh(new THREE.TorusGeometry(0.048,0.018,5,10),probeMat);
    probeCollar.position.y=-0.33; probeGroup.add(probeCollar);
    S._droneProbeGroup=probeGroup;

    // ─ Camera gimbal on front face of fuselage (tilts during flight) ─────────
    var camGimbal=new THREE.Group();
    camGimbal.position.set(0.23,0.06,0); dg.add(camGimbal);
    var camHousingMat=new THREE.MeshStandardMaterial({color:0x0a0a0a,roughness:0.3,metalness:0.6});
    camGimbal.add(new THREE.Mesh(new THREE.BoxGeometry(0.07,0.06,0.08),camHousingMat));
    var camLensMat=new THREE.MeshStandardMaterial({color:0x1133aa,roughness:0.1,metalness:0.1,transparent:true,opacity:0.88,emissive:0x001155,emissiveIntensity:0.5});
    var camLens=new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.022,0.04,8),camLensMat);
    camLens.rotation.z=Math.PI/2; camLens.position.x=0.055; camGimbal.add(camLens);
    S._droneCamGimbal=camGimbal;

    // ─ Status LED (glows cyan in fly mode, green while sampling) ─────────────
    var ledMat=new THREE.MeshStandardMaterial({color:0x00ffff,emissive:0x00ffff,emissiveIntensity:2.5,roughness:0.2});
    var led=new THREE.Mesh(new THREE.SphereGeometry(0.04,6,5),ledMat);
    led.position.set(0,0.28,0); dg.add(led); S._droneLed=led;

    // ─ Point light from beneath the drone ────────────────────────────────────
    var droneLight=new THREE.PointLight(0x22aaff,1.8,7);
    droneLight.position.y=-0.3; dg.add(droneLight); S._droneLight=droneLight;

    // Place drone group on the helipad dock — starts docked, will launch from there
    var dock=S._droneDock;
    dg.position.set(dock.x,dock.y,dock.z); scene.add(dg);
    S._droneMesh=dg;

    // Drone AI — starts in 'recharge' so it visibly launches from the pad on first cycle
    S._droneAi={
      state:'recharge',
      timer:3,              // brief 3 s power-up before first launch
      rechargeTime:20,      // default recharge duration (can scale with battery upgrades)
      orbitAngle:0,
      orbitRadius:half*0.85,
      cruiseY:3.2,
      target:{x:0,y:3.2,z:0},
      sampleSite:null,
      carry:0,
      carryVal:0,
      samplingDone:false,
    };
  }

  /* Advance the hybrid drone one frame (called from the main loop) */
  function _hybridDroneTick(now, dt){
    var dg=S._droneMesh; if(!dg) return;
    var ai=S._droneAi; if(!ai) return;
    var THREE=S.THREE;

    // Spin rotors (faster in fly modes, idle when grounded/recharging)
    var isFlying=(ai.state==='fly_survey'||ai.state==='fly_return'||ai.state==='fly_to_helipad'||ai.state==='descend'||ai.state==='ascend');
    var rotorSpd=isFlying?dt*18:dt*2;
    if(S._droneRotors) S._droneRotors.forEach(function(r,i){ r.rotation.y+=(i%2===0?1:-1)*rotorSpd; });

    // Spin track sprockets and animate tread pads when ground-moving
    var taxiing=(ai.state==='ground_taxi'||ai.state==='ground_drive_to_bank');
    if(S._droneTrackSprockets) S._droneTrackSprockets.forEach(function(sp){ sp.rotation.x+=taxiing?(dt*12):0; });

    // Roll tread pads around the oval when taxiing (forward = positive offset)
    if(taxiing && S._droneTreadPads && S._droneTreadPads.length>0){
      S._droneTreadOffset=(S._droneTreadOffset||0)+dt*3.0;
      var TL_=S._droneTL||1.0, TH_=S._droneTH||0.3;
      if(!S._droneTreadM4) S._droneTreadM4=new THREE.Matrix4();
      var m4_=S._droneTreadM4;
      S._droneTreadPads.forEach(function(tp){
        var th=tp.theta0+S._droneTreadOffset;
        var pz_=TL_*Math.cos(th), py_=TH_*Math.sin(th);
        var nY_=TL_*Math.sin(th), nZ_=TH_*Math.cos(th);
        var nLen_=Math.sqrt(nY_*nY_+nZ_*nZ_); nY_/=nLen_; nZ_/=nLen_;
        var tY_=-nZ_, tZ_=nY_;
        tp.pad.position.set(tp.sx,py_,pz_);
        m4_.set(1,0,0,0, 0,nY_,tY_,0, 0,nZ_,tZ_,0, 0,0,0,1);
        tp.pad.setRotationFromMatrix(m4_);
        var gOff_=0.036;
        tp.grouser.position.set(tp.sx,py_+nY_*gOff_,pz_+nZ_*gOff_);
        tp.grouser.setRotationFromMatrix(m4_);
      });
    }

    // LED color: cyan=flying, green=sampling/depositing, yellow=recharging, orange=loaded
    if(S._droneLed){
      var ledEmit=S._droneLed.material;
      if(ai.state==='sampling'||ai.state==='bank_deposit'){ ledEmit.emissive.set(0x00ff44); ledEmit.color.set(0x00ff44); }
      else if(ai.state==='recharge'){ ledEmit.emissive.set(0xffcc00); ledEmit.color.set(0xffcc00); }
      else if(ai.state==='ground_drive_to_bank'&&(ai.carry||0)>0){ ledEmit.emissive.set(0xff8800); ledEmit.color.set(0xff8800); }
      else { ledEmit.emissive.set(0x00ccff); ledEmit.color.set(0x00ccff); }
      ledEmit.emissiveIntensity=2.0+Math.sin(now*0.012)*0.7;
    }
    if(S._droneLight){ S._droneLight.intensity=isFlying?(1.5+Math.sin(now*0.018)*0.5):0.3; }

    // Probe retraction / extension — folds up while flying (landing gear), lowers for landing/sampling
    if(S._droneProbeGroup){
      var probeIsFlyingHigh=(ai.state==='fly_survey'||ai.state==='fly_return'||ai.state==='fly_to_helipad');
      var probeTargetY=probeIsFlyingHigh?0.20:((ai.state==='sampling')?-0.28:0);
      S._droneProbeGroup.position.y+=(probeTargetY-S._droneProbeGroup.position.y)*Math.min(1,dt*3);
    }

    // Camera gimbal tilt: pitches toward the ground during descent, sampling and bank drive
    if(S._droneCamGimbal){
      var camTgt=0;
      if(ai.state==='fly_survey'||ai.state==='fly_return'||ai.state==='fly_to_helipad') camTgt=-0.25;
      else if(ai.state==='descend'||ai.state==='ground_taxi'||ai.state==='ground_drive_to_bank') camTgt=-0.55;
      else if(ai.state==='sampling'||ai.state==='bank_deposit') camTgt=-0.80;
      else if(ai.state==='ascend') camTgt=0.10;
      S._droneCamGimbal.rotation.x+=(camTgt-S._droneCamGimbal.rotation.x)*Math.min(1,dt*2.5);
    }

    var p=dg.position;

    switch(ai.state){
      // ── Fly survey: slowly orbit the mine perimeter ─────────────────────
      case 'fly_survey':
        ai.orbitAngle+=dt*0.18;
        var tx=Math.cos(ai.orbitAngle)*ai.orbitRadius;
        var tz=Math.sin(ai.orbitAngle)*ai.orbitRadius;
        var ty=ai.cruiseY+Math.sin(now*0.006)*0.35;
        p.x+=(tx-p.x)*Math.min(1,dt*1.4); p.y+=(ty-p.y)*Math.min(1,dt*2); p.z+=(tz-p.z)*Math.min(1,dt*1.4);
        dg.rotation.y=Math.atan2(tx-p.x+0.001, tz-p.z+0.001);
        // Gentle banking roll
        dg.rotation.z=Math.sin(ai.orbitAngle)*0.14;
        ai.timer-=dt;
        if(ai.timer<=0){
          // Sand pit still has ore → sample the claim. Pit worked out → fly to the hills and
          // mountains behind the mine entrances and prospect rock up there instead.
          var hillK=(S.reserve||0)<=0 && S.buildings ? (Math.random()<0.65 || !S.buildings.gemportal ? 'portal' : 'gemportal') : null, hillB=hillK && S.buildings[hillK];
          if(hillB){
            // (Ryan 2026-10-15) it flies over the mountain and out of sight to prospect, then comes back over the ridge
            ai.route=_droneHillRoute(S.gridInfo?S.gridInfo.half:5.6,false,hillK); ai.hillK=hillK;
            ai.sampleSite={x:0, z:0, hill:true};
            S.hud.msg('🤖 The sand pit is worked out — the rover is flying over the mountain to prospect rock beyond the claim.');
            ai.state='rover_out'; ai.timer=0; break;
          } else {
            var ang2=Math.random()*Math.PI*2, rad2=2+Math.random()*7;
            ai.sampleSite={x:Math.cos(ang2)*rad2, z:Math.sin(ang2)*rad2};
          }
          ai.state='descend'; ai.timer=0;
        }
        break;

      // ── Over the mountain and out of sight (prospecting beyond the claim) ──
      case 'rover_out':
        dg.rotation.z+=(0-dg.rotation.z)*Math.min(1,dt*5);
        if(_droneFollowRoute(dg,ai,dt,3.0)){ dg.visible=false; ai.route=null; ai.state='sampling'; ai.timer=25+Math.random()*20; }
        break;
      case 'rover_back':
        dg.visible=true;
        if(_droneFollowRoute(dg,ai,dt,3.0)){ ai.route=null; ai.state='fly_hill_to_bank'; }
        break;

      // ── Descend: lower toward sample site ──────────────────────────────
      case 'descend':
        p.x+=(ai.sampleSite.x-p.x)*Math.min(1,dt*1.2);
        p.z+=(ai.sampleSite.z-p.z)*Math.min(1,dt*1.2);
        var landY=(ai.sampleSite.hill?(ai.sampleSite.y||0):0)+0.3;
        p.y+=(landY-p.y)*Math.min(1,dt*0.9);
        dg.rotation.z+=(0-dg.rotation.z)*Math.min(1,dt*5);
        if(Math.abs(p.y-landY)<0.08 && Math.hypot(p.x-ai.sampleSite.x,p.z-ai.sampleSite.z)<0.5){
          ai.state='ground_taxi'; ai.timer=5+Math.random()*5;
        }
        break;

      // ── Ground taxi: crawl on tracks to exact sample spot ────────────
      case 'ground_taxi':
        p.x+=(ai.sampleSite.x-p.x)*Math.min(1,dt*0.7);
        p.z+=(ai.sampleSite.z-p.z)*Math.min(1,dt*0.7);
        p.y=(ai.sampleSite.hill?(ai.sampleSite.y||0):terrainHeightAt(p.x,p.z))+0.22;
        dg.rotation.y=Math.atan2(ai.sampleSite.x-p.x+0.001, ai.sampleSite.z-p.z+0.001);
        dg.rotation.z=0;
        ai.timer-=dt;
        if(ai.timer<=0){ ai.state='sampling'; ai.timer=8+Math.random()*6; }
        break;

      // ── Sampling: stationary soil core + ore collection ───────────────
      case 'sampling':
        if(!(ai.sampleSite&&ai.sampleSite.hill)) p.y=terrainHeightAt(p.x,p.z)+0.22; else dg.visible=false;   // beyond the hills: out of sight
        dg.rotation.z=0;
        ai.timer-=dt;
        if(ai.timer<=0 && !ai.samplingDone){
          ai.samplingDone=true;
          // Collect ore from the mine reserve (same as worker mechanics)
          var oreCount=0, oreVal_=0;
          if(S.profile && ai.sampleSite && ai.sampleSite.hill){
            // hillside rock: deeper, richer rolls; draws on the mountain's rock reserve, at half rate once that is gone
            var hr=mulberry32(hashSeed('rover-hill|'+S.profile.plotId+'|'+Math.floor(now/1000))), hasRock=(S.rockReserve||0)>0;
            var hRolls=hasRock?Math.min(4,S.rockReserve):2;
            for(var hi=0;hi<hRolls;hi++){
              var hm=rollDig(S.profile, 6+hr()*6, hr);
              if(hasRock) S.rockReserve=Math.max(0,(S.rockReserve||0)-1);
              if(hm && hm.id!=='gravel'){ oreCount++; oreVal_+=(CATALOG[hm.id]?CATALOG[hm.id].value:1)*(hasRock?1:0.5); _workerOreFx(hm,p.x,p.z); }
            }
          } else if(S.profile && (S.reserve||0)>0){
            var numRolls=Math.min(4, S.reserve);
            var rr2=mulberry32(hashSeed('rover|'+S.profile.plotId+'|'+Math.floor(now/1000)));
            for(var ri=0;ri<numRolls;ri++){
              var rm=rollDig(S.profile, 1+rr2()*4, rr2);
              S.reserve=Math.max(0,(S.reserve||0)-1);
              if(rm && rm.id!=='gravel'){ oreCount++; oreVal_+=(CATALOG[rm.id]?CATALOG[rm.id].value:1); _workerOreFx(rm,p.x,p.z); }
            }
          }
          ai.carry=oreCount; ai.carryVal=oreVal_;
          var _fromHill=ai.sampleSite&&ai.sampleSite.hill;
          if(oreVal_>0) S.hud.msg('🤖 Rover '+(_fromHill?'prospected '+oreCount+' rock ore beyond the hills':'sampled '+oreCount+' ore')+' (⚡'+Math.round(oreVal_)+') — '+(_fromHill?'flying':'driving')+' to the bank...');
          else S.hud.msg('🤖 Rover sample complete — '+(_fromHill?'flying':'driving')+' to the bank...');
          if(_fromHill){ var rb=_droneHillRoute(S.gridInfo?S.gridInfo.half:5.6,true,ai.hillK); var r0=rb[0]; p.set(r0.x,r0.y,r0.z); ai.route=rb.slice(1); dg.visible=true; ai.state='rover_back'; }
          else ai.state='ground_drive_to_bank';
          ai.samplingDone=false;
        }
        break;

      // ── From the hills the rover flies back over the camp, then lands at the bank ──
      case 'fly_hill_to_bank': {
        var fb=_bankRoofPos();
        p.x+=(fb.x-p.x)*Math.min(1,dt*1.2); p.z+=(fb.z-p.z)*Math.min(1,dt*1.2);
        var fd=Math.hypot(p.x-fb.x,p.z-fb.z);
        p.y+=(((fd>3)?Math.max(ai.cruiseY,fb.y+1.5):fb.y)-p.y)*Math.min(1,dt*1.6);
        ai.onRoof=true;
        dg.rotation.y=Math.atan2(fb.x-p.x+0.001, fb.z-p.z+0.001);
        dg.rotation.z+=(0-dg.rotation.z)*Math.min(1,dt*4);
        if(fd<1.5){ ai.state='bank_deposit'; ai.timer=2.0; }
        break;
      }

      // ── Ground drive to bank: on-tread journey across terrain ─────────
      case 'ground_drive_to_bank': {
        var bp_=_bankApproachPos();
        var bx_=bp_.x, bz_=bp_.z;
        p.x+=(bx_-p.x)*Math.min(1,dt*0.65);
        p.z+=(bz_-p.z)*Math.min(1,dt*0.65);
        p.y=terrainHeightAt(p.x,p.z)+0.22;
        dg.rotation.y=Math.atan2(bx_-p.x+0.001, bz_-p.z+0.001);
        dg.rotation.z=0;
        if(Math.hypot(p.x-bx_, p.z-bz_)<1.5){ ai.onRoof=false; ai.state='bank_deposit'; ai.timer=2.0; }
        break;
      }

      // ── Bank deposit: pause at bank, credit ore earnings ───────────────
      case 'bank_deposit':
        p.y=ai.onRoof?_bankRoofPos().y:terrainHeightAt(p.x,p.z)+0.22;
        dg.rotation.z=0;
        ai.timer-=dt;
        if(ai.timer<=0 && !ai.samplingDone){
          ai.samplingDone=true;
          if((ai.carryVal||0)>0){
            _creditLive(Math.round(ai.carryVal),'rover');
            S.hud.msg('🤖 Rover deposited ore — ⚡+'+Math.round(ai.carryVal)+' banked! Flying to helipad to recharge...');
          } else {
            S.hud.msg('🤖 Rover at bank — flying to helipad to recharge...');
          }
          addXp(8);
          persist();
          ai.carry=0; ai.carryVal=0;
          ai.state='fly_to_helipad';
          ai.samplingDone=false;
        }
        break;

      // ── Fly to helipad: ascend off ground then fly back to dock ───────
      case 'fly_to_helipad': {
        var dock_h=S._droneDock;
        p.x+=(dock_h.x-p.x)*Math.min(1,dt*1.5);
        p.z+=(dock_h.z-p.z)*Math.min(1,dt*1.5);
        p.y+=(ai.cruiseY-p.y)*Math.min(1,dt*1.4); // climb while flying home
        dg.rotation.y=Math.atan2(dock_h.x-p.x+0.001, dock_h.z-p.z+0.001);
        dg.rotation.z+=(0-dg.rotation.z)*Math.min(1,dt*4);
        if(Math.hypot(p.x-dock_h.x, p.z-dock_h.z)<1.0){
          ai.state='recharge';
          ai.timer=ai.rechargeTime||20;
        }
        break;
      }

      // ── Recharge: sit on pad and charge up before next orbit ───────────
      case 'recharge': {
        var dock_r=S._droneDock;
        p.x+=(dock_r.x-p.x)*Math.min(1,dt*3);
        p.z+=(dock_r.z-p.z)*Math.min(1,dt*3);
        p.y+=(dock_r.y-p.y)*Math.min(1,dt*2.0); // settle onto pad
        dg.rotation.z+=(0-dg.rotation.z)*Math.min(1,dt*6);
        ai.timer-=dt;
        if(ai.timer<=0){
          // Fully recharged — launch for next orbit
          ai.state='fly_survey';
          ai.timer=30+Math.random()*45;
          ai.orbitAngle=Math.atan2(p.x, p.z);
        }
        break;
      }
    }
  }

  /* Spawn previously accumulated drill ore as collectible nuggets near the drill */
  function _spawnDrillOreNuggets(){
    if(!S.drillOre || !S.drill) return;
    var dp = S.buildings.drill ? S.buildings.drill.position : {x: (S.gridInfo?S.gridInfo.half:5.6)+5, z: -((S.gridInfo?S.gridInfo.half:5.6)+4)};
    Object.keys(S.drillOre).forEach(function(id){
      var cnt = S.drillOre[id]||0;
      var mineral = CATALOG[id]; if(!mineral||cnt<=0) return;
      var displayCnt = Math.min(cnt, 6); // cap visual to 6 per type
      for(var k=0;k<displayCnt;k++){
        var ang = (k/displayCnt)*Math.PI*2, r = 1.2+Math.random()*1.4;
        var bx = dp.x + Math.cos(ang)*r, bz = dp.z + Math.sin(ang)*r;
        var by = terrainHeightAt(bx,bz)+0.22;
        var THREE=S.THREE;
        var n=new THREE.Mesh(new THREE.IcosahedronGeometry(0.2,0), new THREE.MeshStandardMaterial({color:mineral.color,metalness:0.5,roughness:0.35,emissive:mineral.color,emissiveIntensity:0.25}));
        n.position.set(bx,by,bz); n.castShadow=true;
        n.userData={mineral:mineral,spin:Math.random()*0.05+0.02,born:performance.now(),baseY:by,fromDrill:true};
        S.scene.add(n); S.nuggets.push(n);
      }
    });
    var drillTotal = countMap(S.drillOre);
    if(drillTotal>0) S.hud.msg('⛏️ The drill left '+drillTotal+' ore near the drill station — collect it!');
  }

  /* ── Controls (first-person: joystick/WASD move, drag to look, tap to interact) ── */
  function setupJoystick(){
    if (!global.nipplejs) return;
    /* JetFuel 2026-10-20: the stick sometimes steered backwards on a landscape phone. nipplejs caches the stick centre
       when it is created; after the phone rotates (or the HUD shrinks for phones) that centre is stale, so the angle is
       measured from the wrong point and directions flip. Rebuild the stick whenever the screen size changes, and
       centre it inside its zone so the centre always matches what the player sees. */
    var mkJoy=function(){
      var zone=S.overlay.querySelector('#cfg-m3d-joy'); if(!zone) return;
      try{ if(S.joy) S.joy.destroy(); }catch(_){}
      var zr=zone.getBoundingClientRect(), half=Math.round((zr.width||110)/2);
      S.joy=global.nipplejs.create({zone:zone,mode:'static',position:{left:half+'px',top:Math.round((zr.height||110)/2)+'px'},color:'rgba(255,255,255,0.9)',size:Math.max(80,Math.min(110,Math.round(zr.width||110)))});
      S.joy.on('move',function(_e,d){ if(d&&d.vector){S.move.x=d.vector.x;S.move.y=d.vector.y; S._joyAt=Date.now();} });
      S.joy.on('end',function(){S.move.x=0;S.move.y=0;});
    };
    mkJoy();
    if(!S._joyResize){ var jt=0; S._joyResize=function(){ clearTimeout(jt); jt=setTimeout(function(){ if(!S||!S.overlay) return; S.move.x=0; S.move.y=0; mkJoy(); },250); };
      window.addEventListener('resize',S._joyResize); window.addEventListener('orientationchange',S._joyResize); }
    window.addEventListener('keydown',onKey); window.addEventListener('keyup',onKey);
    /* iPhone fix (JetFuel 2026-10-14): when iOS pops its text-selection/callout bubble mid-swipe, the joystick never gets
       its touchend and keeps running in one direction. Release the stick whenever no finger is on it any more, when a
       touch is cancelled, the app loses focus or the phone rotates — and block the long-press bubble in the camp. */
    if(!S._joyGuard){ S._joyGuard=true;
      var release=function(){ if(!S) return; S.move.x=0; S.move.y=0; try{ var j=S.joy&&S.joy.get&&S.joy.get(); if(j&&j.ui&&j.ui.front){ j.ui.front.style.transform=''; j.ui.front.style.left=''; j.ui.front.style.top=''; } }catch(_){} };
      var zone=S.overlay.querySelector('#cfg-m3d-joy');
      var onEnd=function(e){ if(!S) return; var still=false; try{ for(var i=0;i<(e.touches||[]).length;i++){ var t=e.touches[i]; if(zone && zone.contains(document.elementFromPoint(t.clientX,t.clientY))) still=true; } }catch(_){} if(!still && (!e.touches || e.touches.length===0 || e.type==='touchcancel')) release(); };
      document.addEventListener('touchend',onEnd,true); document.addEventListener('touchcancel',onEnd,true);
      window.addEventListener('blur',release); document.addEventListener('visibilitychange',release); window.addEventListener('orientationchange',release);
      ['contextmenu','selectstart'].forEach(function(ev){ S.overlay.addEventListener(ev,function(e){ var t=e.target; if(!(t&&/^(INPUT|TEXTAREA)$/.test(t.nodeName))) e.preventDefault(); }); });
    }
  }
  function onKey(e){ var d=e.type==='keydown'; if(d&&/INPUT|SELECT|TEXTAREA/.test((document.activeElement||{}).tagName||'')) return;
    if(e.key==='ArrowUp'||e.key==='w')S.keys.up=d; if(e.key==='ArrowDown'||e.key==='s')S.keys.down=d;
    if(e.key==='ArrowLeft'||e.key==='a')S.keys.left=d; if(e.key==='ArrowRight'||e.key==='d')S.keys.right=d;
    if(d&&(e.key===' '||e.key==='Enter')) digNearest();
  }
  function setupPointer(){
    var cv=S.canvas, drag=null;
    cv.style.touchAction='none';
    cv.addEventListener('pointerdown',function(ev){
      if(drag) return;
      drag={id:ev.pointerId,x:ev.clientX,y:ev.clientY,sx:ev.clientX,sy:ev.clientY,moved:false};
      try{ cv.setPointerCapture(ev.pointerId); }catch(_){}
    });
    cv.addEventListener('pointermove',function(ev){
      if(!drag||ev.pointerId!==drag.id) return;
      var dx=ev.clientX-drag.x, dy=ev.clientY-drag.y;
      if(Math.abs(ev.clientX-drag.sx)+Math.abs(ev.clientY-drag.sy)>7) drag.moved=true;
      if(drag.moved){
        S.yaw-=dx*0.0042;   // same drag-to-look direction in every mine
        S.pitch=Math.max(-1.15,Math.min(0.7,S.pitch-dy*0.0034));
      }
      drag.x=ev.clientX; drag.y=ev.clientY;
    });
    function up(ev){ if(!drag||ev.pointerId!==drag.id) return; var tap=!drag.moved; drag=null; if(tap) tapInteract(ev); }
    cv.addEventListener('pointerup',up);
    cv.addEventListener('pointercancel',function(){ drag=null; });
  }
  function tapInteract(ev){
    var r=S.canvas.getBoundingClientRect();
    var nx=((ev.clientX-r.left)/r.width)*2-1, ny=-((ev.clientY-r.top)/r.height)*2+1;
    S.raycaster.setFromCamera({x:nx,y:ny},S.camera);
    if(S.sackMesh){ var hsk=S.raycaster.intersectObject(S.sackMesh,false); if(hsk.length){ var p0=S.miner.position,dS=Math.hypot(S.sackMesh.position.x-p0.x,S.sackMesh.position.z-p0.z); if(dS<3.2){recoverSack();}else{S.hud.msg('Walk to your sack to recover it');} return; } }
    if(S.saplings.length){ var hsp=S.raycaster.intersectObjects(S.saplings,true); if(hsp.length){ var sg=topGroup(hsp[0].object,S.saplings); if(sg){waterSapling(sg);} return; } }
    // Helipad tap — opens drone command panel
    if(S._helipadPadGroup){ var hh=S.raycaster.intersectObject(S._helipadPadGroup,true); if(hh.length){ openBuilding('helipad'); return; } }
    if(S.workerNpcs&&S.workerNpcs.length){ var wgs=S.workerNpcs.map(function(w){return w.g;}).filter(Boolean), hw=S.raycaster.intersectObjects(wgs,true);
      if(hw.length && hw[0].distance<14){ var hitG=hw[0].object; while(hitG && wgs.indexOf(hitG)<0) hitG=hitG.parent; var wix=wgs.indexOf(hitG); if(wix>=0){ openWorkerPanel(wix); return; } } }
    if(S._furnaceTable && S._furnaceTable.userData.bars && S._furnaceTable.userData.bars.length){ var hfb=S.raycaster.intersectObjects(S._furnaceTable.userData.bars,false); if(hfb.length){ collectFurnaceBars(); return; } }
    var hn=S.raycaster.intersectObjects(S.nuggets,false); if(hn.length){collectNugget(hn[0].object);return;}
    var ht=S.raycaster.intersectObjects(S.trees,true); if(ht.length){chopTree(topGroup(ht[0].object,S.trees));return;}
    var hcl=S.raycaster.intersectObjects(S.clayNodes,false); if(hcl.length){mineClay(hcl[0].object);return;}
    if(S.mineType==='rock' && S.rockWallTargets && S.rockWallTargets.length){
      var hrw=S.raycaster.intersectObjects(S.rockWallTargets,false);
      if(hrw.length){
        var target=hrw[0].object&&hrw[0].object.userData&&hrw[0].object.userData.rockWallTarget;
        if(target){ mineRockWallTarget(target.gx,target.gz,hrw[0].point); return; }
      }
    }
    var hp=S.terrain?S.raycaster.intersectObject(S.terrain,false):[];
    if(hp.length){
      var pt=hp[0].point, nearN=null, nd2=1.44;
      for(var ni2=0;ni2<S.nuggets.length;ni2++){ var n2=S.nuggets[ni2]; var dxn=n2.position.x-pt.x, dzn=n2.position.z-pt.z, dn=dxn*dxn+dzn*dzn; if(dn<nd2){nd2=dn;nearN=n2;} }
      if(nearN){ collectNugget(nearN); return; }  // tapping near a nugget collects — never digs under it
      digAtPoint(pt,false);
    }
  }
  function topGroup(obj,list){ while(obj&&list.indexOf(obj)<0&&obj.parent) obj=obj.parent; return obj; }

  /* ── Dig / collect ── */
  function cellAt(x,z){ var gi=S.gridInfo,gx=Math.floor((x+gi.half)/gi.CELL),gz=Math.floor((z+gi.half)/gi.CELL);
    if(gx<0||gz<0||gx>=gi.GRID||gz>=gi.GRID) return null;
    return {gx:gx,gz:gz,x:(gx+0.5)*gi.CELL-gi.half,z:(gz+0.5)*gi.CELL-gi.half}; }
  function isRockCellUnlocked(gx,gz){
    return !!_activeRockPassable()[gx+'_'+gz];
  }
  function mineRockWallTarget(gx,gz,hitPoint){
    var key=gx+'_'+gz, full=_passableCells(3), passable=_activeRockPassable();
    if(!full[key]){ S.hud.msg('⛰️ Solid bedrock — this way does not open.'); return false; }
    if(passable[key]) return digAtPoint(_tunnelCellCenter(gx,gz,S.gridInfo.CELL,S.gridInfo.half), false);
    var n=_rockPassableNeighbors(passable,gx,gz);
    if(!n.w&&!n.e&&!n.n&&!n.s){ S.hud.msg('Move closer to the wall before mining.'); return false; }
    var p=S.miner.position, wx=hitPoint?hitPoint.x:_tunnelCellCenter(gx,gz,S.gridInfo.CELL,S.gridInfo.half).x, wz=hitPoint?hitPoint.z:_tunnelCellCenter(gx,gz,S.gridInfo.CELL,S.gridInfo.half).z;
    var dx=wx-p.x, dz=wz-p.z;
    if(dx*dx+dz*dz>22){ S.hud.msg('Too far — move closer to the wall'); return false; }
    S.rockUnlockedCells[key]=true;
    _recomputeRockDepthTier();
    _buildRockTierWalls(S.scene,S.gridInfo.GRID,S.gridInfo.CELL,S.gridInfo.half);
    if(S.tracks) _buildRockHaulTracks(S.scene,S.gridInfo.CELL,S.gridInfo.half);
    S.hud.msg('⛏️ Wall broken — new tunnel opened.');
    persist();
    return digAtPoint(_tunnelCellCenter(gx,gz,S.gridInfo.CELL,S.gridInfo.half), true);
  }
  function digNearest(){
    S.raycaster.setFromCamera({x:0,y:-0.3},S.camera);
    var hp=S.terrain?S.raycaster.intersectObject(S.terrain,false):[];
    if(!hp.length){ S.hud.msg('Aim at the '+(S.mineType==='gem'?'crystal floor':S.mineType==='rock'?'tunnel floor':'sand pit')+' and press DIG'); return; }
    digAtPoint(hp[0].point,false);
  }
  function digAtPoint(pt,quiet){
    var c=cellAt(pt.x,pt.z);
    if(!c){ if(!quiet)S.hud.msg('Dig inside the '+(S.mineType==='gem'?'crystal cavern':S.mineType==='rock'?'tunnel':'sand pit')+' (by the rope ring)'); return false; }
    if(S.mineType==='rock' && !isRockCellUnlocked(c.gx,c.gz)){
      return mineRockWallTarget(c.gx,c.gz,pt); }
    var p=S.miner.position,dx=c.x-p.x,dz=c.z-p.z;
    if(dx*dx+dz*dz>22){ S.hud.msg('Too far — move closer'); return false; }
    var curReserve=S.mineType==='gem'?S.gemReserve:(S.mineType==='rock'?S.rockReserve:S.reserve);
    if(curReserve<=0){ S.hud.msg(S.mineType==='gem'?'💎 Crystal Cavern exhausted — this plot is FULLY DEVELOPED! Max value reached; your workers now earn peak idle income.':S.mineType==='rock'?'⛰️ Rock mine exhausted! The 💎 Crystal Cavern has unsealed — members can enter from the surface camp.':'⛏️ Sand pit exhausted! The ⛰️ rock mine is now unlocked — visit the MINE ENTRANCE to descend.'); return false; }
    if(S.stamina<digCost()){
      if(S.miner.position.y<-2){ passOut(); return false; }
      S.hud.msg('💪 Out of stamina — rest a moment'); return false; }
    if(S.invCount>=S.backpackCap){ S.hud.msg('🎒 Backpack full — sell at the merchant'); return false; }
    var deepF=Math.min(1,Math.max(0,(-p.y-3)/4));
    var cellKey=c.gx+'_'+c.gz, nextDepthM=((S.cellDepth[cellKey]||0)+1)*0.5;
    if((deepF>0.6||nextDepthM>6)&&!(S.lantern&&S.oil>0)){ S.hud.msg('🕯️ Too dark to dig — need a lit lantern (buy at the General Store, fill with oil)'); return false; }
    S.stamina-=digCost();
    S.cellDepth[cellKey]=(S.cellDepth[cellKey]||0)+1;
    var depth=S.cellDepth[cellKey], depthM=depth*0.5;
    S.swing=1; addXp(2);
    if(depthM>maxDepthReach()){ S.hud.msg('🪢 Bedrock — upgrade your rope to dig deeper'); S.hud.refresh(); return true; }
    if(S.mineType!=='rock'&&S.mineType!=='gem') deformPit(c.x,c.z,0.55,1.7);
    if(S.sandFX){
      // throw the scoop to the right of the player, like a real shovel toss
      var ry=S.yaw, tx=Math.cos(ry)*0.8, tz=-Math.sin(ry)*0.8;
      S.sandFX.burst(c.x, terrainHeightAt(c.x,c.z)+0.05, c.z, tx, tz, S.mineType==='sand'?240:140, S.mineType==='sand'?(depth>6?0xa98355:0xd9b77f):null);
      if(S.viewmodel&&S.viewmodel.userData&&S.viewmodel.userData.load){ var ld=S.viewmodel.userData.load; ld.visible=true; clearTimeout(S._loadT); S._loadT=setTimeout(function(){ ld.visible=false; },520); }
    } else spawnDust(c.x, terrainHeightAt(c.x,c.z)+0.35, c.z);
    spawnRubble(c.x, terrainHeightAt(c.x,c.z)+0.1, c.z);
    var rnd=mulberry32(hashSeed(S.profile.plotId+'|'+c.gx+'|'+c.gz+'|'+depth));
    if(depthM>=2 && rnd()<0.18){ S.clay++; S.hud.msg('🟤 Clay seam — +1 clay (furnace material)'); }
    if(depthM>S.deepest){ S.deepest=depthM; persist();
      if(S.deepest>=ROCK_UNLOCK_DEPTH && !S.unlockedRock && !S._rockHintShown){ S._rockHintShown=true; S.hud.msg('⛰️ You\'ve hit deep rock — the mountain mine unseals once the sand pit is fully mined out ('+(S.reserve||0)+' minerals left).'); }
      else if(S.deepest>=5 && !S.lantern && !S._darkWarned){ S._darkWarned=true; S.hud.msg('🕯️ It gets dark below 6m — buy a lantern & oil at the General Store'); }
    }
    for(var i=0;i<digYield();i++){ var m=rollDig(S.profile,depthM,rnd); if(m&&m.id!=='gravel') spawnNugget(c,m); }
    if(S.mineType==='gem'){
      // Crystal Cavern always spawns gem-mine minerals — pure gem deposit
      var gemRawPool=GEM_MINE_RAW_IDS.filter(function(id){ var cat=CATALOG[id]; return cat && depthM>=cat.depthMin && depthM<=cat.depthMax; });
      if(!gemRawPool.length) gemRawPool=GEM_MINE_RAW_IDS;
      var gm2=CATALOG[gemRawPool[Math.floor(rnd()*gemRawPool.length)]];
      if(gm2) spawnNugget(c,gm2);
      if(rnd()<0.3){ var gm3=CATALOG[gemRawPool[Math.floor(rnd()*gemRawPool.length)]]; if(gm3) spawnNugget(c,gm3); }
    } else if(S.mineType==='rock' && rnd()<(S.tracks?0.30:0.22)){ var gm=CATALOG[ROUGH_GEM_IDS[Math.floor(rnd()*ROUGH_GEM_IDS.length)]]; if(gm) spawnNugget(c,gm); }
    if(S.mineType==='rock') _recomputeRockDepthTier();
    S.hud.refresh();
    return true;
  }
  function spawnNugget(cell,mineral){
    var THREE=S.THREE;
    var n=new THREE.Mesh(new THREE.IcosahedronGeometry(0.2,0), new THREE.MeshStandardMaterial({color:mineral.color,metalness:0.5,roughness:0.35,emissive:mineral.color,emissiveIntensity:0.25}));
    var bx=cell.x+(Math.random()-0.5)*0.5, bz=cell.z+(Math.random()-0.5)*0.5;
    var by=terrainHeightAt(bx,bz)+0.22;
    n.position.set(bx,by,bz);
    n.castShadow=true; n.userData={mineral:mineral,spin:Math.random()*0.05+0.02,born:performance.now(),baseY:by};
    if(S.mineType==='gem'){ S.gemReserve=Math.max(0,S.gemReserve-1); }
    else if(S.mineType==='rock'){ S.rockReserve=Math.max(0,S.rockReserve-1); }
    else { S.reserve=Math.max(0,S.reserve-1); }
    var activeRes=S.mineType==='gem'?S.gemReserve:(S.mineType==='rock'?S.rockReserve:S.reserve);
    S.scene.add(n); S.nuggets.push(n); S.hud.msg(mineral.emoji+' '+mineral.name+' exposed! Tap to collect');
    if(activeRes===20&&!S._reserveLowWarned){ S._reserveLowWarned=true; S.hud.msg(S.mineType==='gem'?'⚠️ Crystal Cavern seam thinning — nearly exhausted!':S.mineType==='rock'?'⚠️ Rock mine seam thinning (~20 digs) — push deeper!':'⚠️ Plot reserve running low (~20 digs left) — consider working another plot soon'); }
    if(activeRes===0){
      addXp(25); persist();
      if(S.mineType==='gem'){
        celebrateMineComplete('PLOT FULLY DEVELOPED!','💎 The Crystal Cavern is mined out — you\'ve completed every mine on this plot.','🏆 Max plot value reached (×4) — hold it for peak idle income, or cash in your investment.');
      } else if(S.mineType==='rock'){
        celebrateMineComplete('ROCK MINE COMPLETE!','⛰️ The rock seam is exhausted — every tunnel dug, every ore hauled.','💎 The Crystal Cavern has unsealed for members — return to the surface camp to enter.');
      } else {
        celebrateMineComplete('SAND PIT COMPLETE!','⛏️ You\'ve mined the pit down to bedrock — the surface is exhausted.','⛰️ The ROCK MINE is now unlocked! Head to the Mine Entrance and remove the planks.');
      }
    }
  }
  function collectNugget(n){
    var p=S.miner.position,dx=n.position.x-p.x,dz=n.position.z-p.z;
    if(dx*dx+dz*dz>16){S.hud.msg('Walk over the '+n.userData.mineral.name+' to grab it');return;}
    if(S.invCount>=S.backpackCap){S.hud.msg('🎒 Backpack full');return;}
    var id=n.userData.mineral.id; S.inventory[id]=(S.inventory[id]||0)+1; S.invCount++; S.sessionCollected=(S.sessionCollected||0)+1;
    if(id==='clay'){ S.clay++; }
    // If this nugget came from the drill, remove it from drillOre accumulation
    if(n.userData.fromDrill && S.drillOre && S.drillOre[id]>0){
      S.drillOre[id]--; if(!S.drillOre[id]) delete S.drillOre[id];
    }
    S.scene.remove(n); S.nuggets=S.nuggets.filter(function(x){return x!==n;}); S.hud.refresh();
  }
  function _nearestChoppableTree(p){ var best=null, bd=Infinity; (S.trees||[]).forEach(function(t){ if(!t||!t.userData||!t.userData.tree||t.userData.stump||!(t.userData.wood>0)) return; var d=Math.hypot(t.position.x-p.x,t.position.z-p.z); if(d<bd){ bd=d; best=t; } }); return best; }
  function chopTree(g){ if(!g||!g.userData.tree||g.userData.stump){ if(g&&g.userData&&g.userData.stump)S.hud.msg('🌱 Just a stump — it\'s regrowing'); return; } var p=S.miner.position,dx=g.position.x-p.x,dz=g.position.z-p.z; if(dx*dx+dz*dz>12){S.hud.msg('Walk to the tree to chop it');return;} if(S.stamina<8){S.hud.msg('💪 Too tired to chop');return;} S.stamina-=8; g.userData.wood--; S.wood++; g.scale.multiplyScalar(0.78); S.hud.msg('🪵 +1 wood'); if(g.userData.wood<=0){ g.userData.stump=true; g.userData.regrowAt=Date.now()+180000; g.scale.set(0.22,0.16,0.22); S.hud.msg('🌲 Stump left — it regrows in ~3 min (or plant 🌱 seeds)'); } S.hud.refresh(); persist(); }
  function mineClay(m){ if(!m||!m.userData.clay)return;
    if(m.userData.seam && (m.userData.growth||0)<1){ S.hud.msg('🟤 This clay seam is still forming — it grows as you mine out the sand pit ('+Math.round((m.userData.growth||0)*100)+'%)'); return; } var p=S.miner.position,dx=m.position.x-p.x,dz=m.position.z-p.z; if(dx*dx+dz*dz>12){S.hud.msg('Walk to the clay to dig it');return;} if(S.stamina<6){S.hud.msg('💪 Too tired');return;} S.stamina-=6; m.userData.amt--; S.clay++; S.hud.msg('🟤 +1 clay'); if(m.userData.amt<=0 && m.userData.seam){ m.userData.amt=3; m.userData.growth=0; m.userData.regrowFrom=S.reserve||0; m.scale.setScalar(0.25); m.position.y=0.085; S.hud.msg('🟤 +1 clay — seam dug out; it will re-form as you keep mining the pit'); }
    else if(m.userData.amt<=0){ S.scene.remove(m); S.clayNodes=S.clayNodes.filter(function(x){return x!==m;}); } S.hud.refresh(); persist(); }

  /* Server credit + logging */
  function creditServer(amount, source){
    try{
      if (!S || !S.plot || !S.plot.player || S.plot.player.supabaseOnly) return;
      if(global.ArayaEconomy&&global.ArayaEconomy.logEvent){ global.ArayaEconomy.logEvent('earn','gameplay',{context:{game:'clark-fork-gold',source:source,plot:S.profile?S.profile.plotId:''},amount:amount}); }
    }catch(e){}
  }

  /* Sell resources — shared server-backed helper */
  // mine-settle already credited the server ledger — mirror that in the live balance (never the local delta)
  /* (Ryan 2026-10-15) The server's sellable-ore pool for this plot (the whole camp: sand + rock + crystal). It no longer
     overwrites the camp's per-mine counts — that made the sand pit read 0 while the crew still had ore to dig. */
  function _noteSellReserve(r){ if(r && r.reserveLeft!=null && isFinite(Number(r.reserveLeft))) S.sellReserveLeft=Math.max(0,Number(r.reserveLeft)); }
  /** A clear sale message: what went to your balance now, and what was added to your banked Energy above the daily allowance. */
  function _saleMsg(r, what, credited){
    var banked=Math.max(0,Math.round(Number(r&&r.banked)||0)), paid=Math.round(Number(credited)||0), tot=paid+banked;
    if(banked>0 && paid<=0) return '💰 Sold '+what+' for ⚡'+tot.toLocaleString()+' — today\'s payout allowance is used up, so all ⚡'+banked.toLocaleString()+' was added to your 🏦 banked Energy. It pays into your balance first when the allowance resets (00:00 UTC) — see Energy Wallet → Energy Ledger.';
    if(banked>0) return '💰 Sold '+what+' for ⚡'+tot.toLocaleString()+': ⚡'+paid.toLocaleString()+' to your balance now + ⚡'+banked.toLocaleString()+' added to your 🏦 banked Energy (daily allowance reached — pays out first when it resets).';
    return '💰 Sold '+what+' for ⚡'+paid.toLocaleString()+' Energy';
  }
  function _serverCredited(r, credited){
    var lp=_livePlayer(); if(!lp) return;
    if(r && r.energy!=null && isFinite(Number(r.energy))) lp.arayaEnergyBalance=Number(r.energy);
    else lp.arayaEnergyBalance=(Number(lp.arayaEnergyBalance)||0)+credited;
    // one balance everywhere: refresh the 2D header and settle the camp's pending Energy right away
    try{ global.cfgGame&&global.cfgGame._updateHUD&&global.cfgGame._updateHUD(); }catch(e){}
    try{ _settleCamp(); }catch(e){}
    if(r && r.capped){ try{ global.cfgGame._capNotice({paid:Number(r.credited)||0, banked:Number(r.banked)||0, source:'3D mine sale'}); }catch(e){} }
  }
  // counts (optional): { mineralId: n } to sell just part of the pack
  function _sellInventoryFiltered(filterFn, label, xpFactor, afterFn, counts){
    if(S._selling){S.hud.msg('⏳ Sale in progress…');return;}
    var sellIds=Object.keys(S.inventory).filter(function(id){ return (S.inventory[id]||0)>0 && filterFn(id); });
    var items=sellIds.map(function(id){ var n=S.inventory[id]; if(counts) n=Math.min(n, counts[id]||0); return {mineralId:id,count:n}; }).filter(function(it){ return it.count>0; });
    var snapCount=items.reduce(function(s,it){return s+it.count;},0);
    if(!snapCount){S.hud.msg('No '+label+' to sell — dig some first');return;}
    S._selling=true;
    getToken().then(function(token){ return post('mine-settle',{plotId:S.profile.plotId,region:S.profile.region,mineralScore:S.profile.mineralScore,items:items,mode:'ore',level:S.level},token); })
    .then(function(r){
      if(!r||!r.ok){
        var errTxt=r&&(r.reason||r.error)||'';
        var msg=errTxt?('❌ '+errTxt):'❌ Sale rejected — try again';
        if(/reserve exhausted/i.test(errTxt)) msg='⛔ This claim\'s whole ore reserve has been sold (sand pit, rock mine and crystal mine together) — ship ore to the Market to trade it instead.';
        if(/not authenticated|401/i.test(errTxt)) msg='❌ Session expired — refresh the page to re-login, then try selling again';
        S.hud.msg(msg); S._selling=false; return;
      }
      // mine-settle already returns energy NET of the 8% assay fee + level multiplier.
      // Re-applying *0.92*levelMult() here double-discounted the optimistic HUD
      // (under-counting at low levels, over-counting from lvl 6+). Use the server value directly.
      var credited=Math.round(r.credited*100)/100;
      _serverCredited(r, credited); S.earnedTotal+=credited+Math.max(0,Number(r.banked)||0); creditServer(credited,label+'-sale'); addXp(Math.max(1,Math.round(snapCount*(xpFactor||0.5))));
      items.forEach(function(it){ var n=r.accepted?Math.min(it.count,Number(r.accepted[it.mineralId])||0):it.count; S.inventory[it.mineralId]=Math.max(0,(S.inventory[it.mineralId]||0)-n); if(!S.inventory[it.mineralId]) delete S.inventory[it.mineralId]; }); S.invCount=countMap(S.inventory);   // only what the buyer took
      S.hud.refresh(); persist();
      _noteSellReserve(r);
      S.hud.msg(_saleMsg(r, snapCount+' '+label, credited));
      if(afterFn) afterFn(); else openBuilding('sellscreen');
    }).catch(function(){ S.hud.msg('Sale failed — try again'); S._selling=false; }).then(function(){ if(S) S._selling=false; });
  }

  /* Ship mined items to the player's Market Vault (Market → Sell tab) so they can
     be listed, auctioned or traded with other players for gold or Energy. Uses the
     same per-plot mineral rules and finite reserve as the merchant (anti-mint). */
  function shipToMarket(only){   // only: { id: count } to ship just some (2026-10-20), otherwise the whole backpack + bars
    if(S._shipping){ S.hud.msg('⏳ Shipping…'); return; }
    var game=global.cfgGame; var pl=S.plot&&S.plot.player;
    if(!game||!game._api||!pl||!pl.userId){ S.hud.msg('Sign in to use the market'); return; }
    var items=Object.keys(S.inventory).filter(function(id){ return (S.inventory[id]||0)>0 && (CATALOG[id]||id.indexOf('cut_')===0||id.indexOf('jewel_')===0) && (!only || only[id]); })
      .map(function(id){ return {mineralId:id,count:only?Math.min(only[id],S.inventory[id]):S.inventory[id]}; });
    Object.keys(S.bars||{}).forEach(function(k){ if(S.bars[k]>0 && (!only || only['bar_'+k])) items.push({mineralId:'bar_'+k,count:only?Math.min(only['bar_'+k],S.bars[k]):S.bars[k]}); });
    var n=items.reduce(function(s,it){return s+it.count;},0);
    if(!n){ S.hud.msg('Nothing to ship — dig some ore first'); return; }
    if(n>500){ items=items.slice(); var left=500; items=items.map(function(it){ var c=Math.min(it.count,left); left-=c; return {mineralId:it.mineralId,count:c}; }).filter(function(it){return it.count>0;}); }
    S._shipping=true; S.hud.msg('📦 Shipping to your Market Vault…');
    game._api.post('/vault/deposit',{userId:pl.userId,plotId:S.profile.plotId,region:S.profile.region,mineralScore:S.profile.mineralScore,items:items})
    .then(function(r){
      var shipped=r&&r.shipped||{}; var total=0;
      Object.keys(shipped).forEach(function(id){
        var q=shipped[id]; total+=q;
        if(id.indexOf('bar_')===0){ var k=id.slice(4); S.bars[k]=Math.max(0,(S.bars[k]||0)-q); if(!S.bars[k]) delete S.bars[k]; }
        else { S.inventory[id]=Math.max(0,(S.inventory[id]||0)-q); if(!S.inventory[id]) delete S.inventory[id]; }
      });
      S.barsCount=Object.keys(S.bars||{}).reduce(function(s,k){return s+S.bars[k];},0);
      S.invCount=countMap(S.inventory);
      _noteSellReserve(r);
      S.hud.refresh(); persist();
      S.hud.msg('📦 Shipped '+total+' items to your Market Vault — open Market → Sell to list them');
      openBuilding('sellscreen');
    }).catch(function(e){ S.hud.msg('❌ '+((e&&e.message)||'Shipping failed')); })
    .then(function(){ if(S) S._shipping=false; });
  }

  /** (Ryan 2026-10-16) Ship items straight from the bank vault to the Market Vault (Market → Sell, trades, the factory). */
  function shipVaultToMarket(map){
    if(S._shipping){ S.hud.msg('⏳ Shipping…'); return; }
    var game=global.cfgGame, pl=S.plot&&S.plot.player; if(!game||!game._api||!pl||!pl.userId){ S.hud.msg('Sign in to use the market'); return; }
    var items=[], left=500; Object.keys(map||{}).forEach(function(id){ var n=Math.min(map[id]||0,(S.vault||{})[id]||0,left); if(n>0){ items.push({mineralId:id,count:n}); left-=n; } });
    if(!items.length){ S.hud.msg('Nothing in the vault to ship'); return; }
    S._shipping=true; S.hud.msg('📦 Shipping from the bank vault to your Market Vault…');
    game._api.post('/vault/deposit',{userId:pl.userId,plotId:S.profile.plotId,region:S.profile.region,mineralScore:S.profile.mineralScore,items:items}).then(function(r){
      var shipped=(r&&r.shipped)||{}, total=0, skipped=0;
      Object.keys(shipped).forEach(function(id){ var q=shipped[id]; total+=q; S.vault[id]=Math.max(0,(S.vault[id]||0)-q); if(!S.vault[id]) delete S.vault[id]; });
      items.forEach(function(it){ skipped+=Math.max(0,it.count-(shipped[it.mineralId]||0)); });
      _noteSellReserve(r); persist(); S.hud.refresh();
      S.hud.msg('📦 Shipped '+total+' item'+(total===1?'':'s')+' to your Market Vault — sell or trade them in Market → Sell on the map'+(skipped?(' ('+skipped+' couldn\'t be shipped from this plot)'):''));
      openBuilding('bank');
    }).catch(function(e){ S.hud.msg('❌ '+((e&&e.message)||'Shipping failed')); }).then(function(){ if(S) S._shipping=false; });
  }
  /** A "how many?" box (number, 1…max). Returns 0 if cancelled. */
  function _askQty(q, max){ var v=prompt(q+'\n\nYou have '+max+'. Type a number (or leave it at '+max+' for all).', String(max)); if(v==null) return 0; var n=Math.floor(Number(String(v).replace(/[^0-9.]/g,''))); return n>0?Math.min(n,max):0; }
  function _loadImportList(box){
    var api=global.cfgGame&&global.cfgGame._api, pl=S.plot&&S.plot.player; if(!api||!pl||!pl.userId||!box){ if(box) box.textContent='Sign in to use the Market Vault.'; return; }
    api.get('/camps/inventory?userId='+encodeURIComponent(pl.userId)).then(function(d){
      if(!S||!box.isConnected) return; var all=(d&&d.marketVault)||[], mv=all.filter(function(x){ return x.importable!==false; });
      if(!mv.length){ box.innerHTML=all.length?'Only graded workshop gems are in your Market Vault — those are sold, traded or set into jewelry on the map.':'Your Market Vault is empty. Buy materials from other players in Market → Buy (on the map), then import them here.'; return; }
      box.innerHTML='<div style="font-size:11px;color:#9a8f7a;margin-bottom:4px">Small shipping fee: 2% of the items\' value in ⚡ Energy (min ⚡0.5 a trip, up to 500 items).</div>'; box.style.textAlign='left';
      var ia=document.createElement('button'); ia.textContent='📥 Import everything from the Market Vault ('+mv.reduce(function(t,x){ return t+x.qty; },0)+')'; ia.style.cssText='display:block;width:100%;padding:8px;margin:0 0 6px;border:1px solid rgba(120,220,140,.45);border-radius:10px;background:rgba(60,140,80,.25);color:#cfe;font-weight:700;cursor:pointer';
      ia.onclick=function(){ var o={}; mv.forEach(function(x){ o[x.id]=x.qty; }); importFromMarket(o); }; box.appendChild(ia);
      mv.slice(0,40).forEach(function(it){ var r=_rowEl(it.icon||'📦', it.qty, it.name, it.qty+' in your Market Vault');
        _mini(r,'📥 Import…','go',function(){ var n=_askQty('Import how many '+it.name+' into this camp\'s bank?', it.qty); if(n) importFromMarket(it.id, n); }); box.appendChild(r); });
    }).catch(function(e){ if(box) box.textContent='Could not read your Market Vault: '+((e&&e.message)||e); });
  }
  function importFromMarket(id, n){
    var api=global.cfgGame&&global.cfgGame._api, pl=S.plot&&S.plot.player; if(!api||!pl) return; if(S._importing) return; S._importing=true;
    var items={}; if(id && typeof id==='object') items=id; else items[id]=n;
    _settleCamp().catch(function(){}).then(function(){ return api.post('/camps/import',{userId:pl.userId, plotId:S.profile.plotId, items:items}); }).then(function(r){
      var got=(r&&r.items)||{}, t=0; S.vault=S.vault||{};
      Object.keys(got).forEach(function(k){ S.vault[k]=(S.vault[k]||0)+got[k]; t+=got[k]; });
      var lp=_livePlayer(); if(lp && isFinite(r.tm)) lp.arayaEnergyBalance=Number(r.tm);
      persist(); S.hud.refresh(); S.hud.msg(r.message||('📥 Imported '+t)); openBuilding('bank');
    }).catch(function(e){ S.hud.msg('❌ '+((e&&e.message)||'Import failed')); }).then(function(){ if(S) S._importing=false; });
  }
  /** Items shipped from this camp on the 2D map (Market Vault → Import from camps) or by the factory leave the camp here:
   *  taken from the bank vault first, then the backpack / bars. Each shipment is applied once (S.debitsApplied). */
  function _applyCampDebits(){
    try{ var api=global.cfgGame&&global.cfgGame._api, pl=S.plot&&S.plot.player; if(!api||!pl||!pl.userId) return;
      api.get('/camps/debits?userId='+encodeURIComponent(pl.userId)+'&plotId='+encodeURIComponent(S.profile.plotId)).then(function(d){
        if(!S||!d||!d.debits||!d.debits.length) return; var done=S.debitsApplied||(S.debitsApplied=[]), n=0;
        d.debits.forEach(function(db){ if(done.indexOf(db.id)>=0) return;
          Object.keys(db.items||{}).forEach(function(id){ var q=db.items[id];
            if(id.indexOf('bar_')===0){ var bk=id.slice(4), tv=Math.min(q,(S.vault[id]||0)); if(tv){ S.vault[id]-=tv; if(!S.vault[id]) delete S.vault[id]; q-=tv; } if(q>0){ S.bars[bk]=Math.max(0,(S.bars[bk]||0)-q); if(!S.bars[bk]) delete S.bars[bk]; } }
            else { var fv=Math.min(q,(S.vault[id]||0)); if(fv){ S.vault[id]-=fv; if(!S.vault[id]) delete S.vault[id]; q-=fv; } if(q>0){ S.inventory[id]=Math.max(0,(S.inventory[id]||0)-q); if(!S.inventory[id]) delete S.inventory[id]; } }
            n+=db.items[id]; });
          done.push(db.id); });
        if(done.length>100) S.debitsApplied=done.slice(-100);
        if(n){ S.barsCount=countMap(S.bars); S.invCount=countMap(S.inventory); persist(); try{ S.hud.refresh(); }catch(_){} S.hud.msg('🚂 '+n+' item'+(n===1?'':'s')+' you shipped to the Market Vault left on the train'); }
      }).catch(function(){}); }catch(_){}
  }
  /* Merchant sell screen — raw ore (metals, pyrite, gravel; not rough gems/cut/jewel) */
  function sellOre(){
    _sellInventoryFiltered(function(id){ return CATALOG[id]&&ROUGH_GEM_IDS.indexOf(id)<0&&id.indexOf('cut_')!==0&&id.indexOf('jewel_')!==0; }, 'ore', 0.5);
  }

  /* Sell screen — rough gemstones only (garnet, sapphire, quartz, gold nugget) */
  function sellRoughGems(){
    _sellInventoryFiltered(function(id){ return ROUGH_GEM_IDS.indexOf(id)>=0; }, 'rough gems', 1);
  }

  /* Bank — sell cut gems and jewelry */
  function sellCutGemsAndJewelry(){
    _sellInventoryFiltered(function(id){ return id.indexOf('cut_')===0||id.indexOf('jewel_')===0; }, 'gems & jewelry', 3, function(){ openBuilding('bank'); });
  }

  /* Sell screen — sell all wood locally (no server endpoint for raw timber) */
  function sellWood(n){
    if(!S.wood){S.hud.msg('No wood to sell — chop some trees first');return;}
    var count=Math.min(S.wood, n>0?n:S.wood), earned=Math.round(count*WOOD_VALUE*levelMult()*marketMult()*100)/100;
    S.wood-=count; _localEnergy+=earned; _tmBk('Wood sales', earned); S.earnedTotal+=earned;
    creditServer(earned,'wood-sale'); addXp(Math.max(1,Math.round(count/3)));
    S.hud.refresh(); persist();
    S.hud.msg('🪵 Sold '+count+' wood for ⚡'+earned+' Energy');
    openBuilding('sellscreen');
  }

  /* Furnace — smelt ore into bars (needs wood; furnace built with clay) */
  function washOreForSmelting(){
    if(!S.sluice){ S.hud.msg('Build the sluice box first to wash gold/silver ore'); return; }
    if(S.washJob){ S.hud.msg('🧺 Already washing — '+Math.ceil((S.washJob.readyAt-Date.now())/1000)+'s left'); return; }
    var raw=0, items={};
    GOLD_SILVER_ORE_IDS.forEach(function(id){ var n=S.inventory[id]||0; if(n>0){ items[id]=n; raw+=n; } });
    if(!raw){ S.hud.msg('No raw gold/silver ore to wash'); return; }
    var fuelNeed=Math.max(1,Math.ceil(raw/5));
    if((S.fuel||0)<fuelNeed){ S.hud.msg('Need ⛽'+fuelNeed+' fuel to run the sluice wash'); return; }
    GOLD_SILVER_ORE_IDS.forEach(function(id){ if(!items[id]) return; S.inventory[id]-=items[id]; S.invCount-=items[id]; if(!S.inventory[id]) delete S.inventory[id]; });
    S.fuel=Math.max(0,(S.fuel||0)-fuelNeed);
    var secs=Math.ceil(raw*6);
    S.washJob={ items:items, count:raw, readyAt:Date.now()+secs*1000, total:secs*1000 };
    persist(); S.hud.refresh();
    S.hud.msg('🧺 Washing '+raw+' ore — ready in '+secs+'s');
    openBuilding('sluice');
  }
  function smeltAll(quiet){ quiet=(quiet===true);
    if(!S.furnaces){ if(!quiet) S.hud.msg('Build a furnace first (needs 5 clay)'); return; }
    var J=_sj(), free=[]; for(var fi=0;fi<J.length;fi++) if(!J[fi]) free.push(fi);
    if(!free.length){ var soon=Math.min.apply(null,J.map(function(j){ return j?j.readyAt:Infinity; })); S.hud.msg('🔥 Every furnace is busy — the next one is free in '+Math.max(1,Math.ceil((soon-Date.now())/1000))+'s'); return; }
    var started=[], total=0, steelT=0;
    free.forEach(function(fi){
      var items={}, count=0, steel=0, woodLeft=Math.min(S.wood||0, FURNACE_BATCH);
      var iron=S.inventory.iron||0, coal=S.inventory.coal||0;
      while(iron>0 && coal>0 && woodLeft>0){ iron--; coal--; woodLeft--; steel++; count++; }
      if(steel){ S.inventory.iron=iron; if(!S.inventory.iron) delete S.inventory.iron; S.inventory.coal=coal; if(!S.inventory.coal) delete S.inventory.coal; S.invCount-=steel*2; }
      BUILD_METAL_ORE_IDS.forEach(function(id){ while((S.inventory[id]||0)>0 && woodLeft>0){ S.inventory[id]--; S.invCount--; woodLeft--; items[id]=(items[id]||0)+1; count++; if(!S.inventory[id])delete S.inventory[id]; } });
      GOLD_SILVER_ORE_IDS.forEach(function(id){ while((S.washedOre[id]||0)>0 && woodLeft>0){ S.washedOre[id]--; woodLeft--; items[id]=(items[id]||0)+1; count++; if(!S.washedOre[id])delete S.washedOre[id]; } });
      if(!count) return;
      S.wood=(S.wood||0)-count;
      var secs=Math.ceil(count*20);   // 20 s per bar in each furnace — furnaces work side by side
      J[fi]={ items:items, steel:steel, count:count, readyAt: Date.now()+secs*1000, total:secs*1000, furnace:fi };
      started.push('furnace '+(fi+1)+': '+count+' bar'+(count>1?'s':'')+' ('+secs+'s)'); total+=count; steelT+=steel;
    });
    S.washedCount=countMap(S.washedOre);
    if(!total){ S.hud.msg('Need washed gold/silver ore or copper/iron + 🪵 wood to smelt'); return; }
    persist(); S.hud.refresh();
    S.hud.msg((quiet?'🔥 Your crew is smelting ':'🔥 Smelting ')+total+' bar'+(total>1?'s':'')+(quiet?' for a drill':'')+' — '+started.join(' · ')+(steelT?(' · includes '+steelT+' steel'):''));
    if(!quiet) openBuilding('furnace');
  }
  /* Ryan 2026-10-13: max 3 furnaces — 1st at level 1, 2nd at level 5, 3rd at level 10; each smelts 25 bars per batch. */
  var FURNACE_MAX=3, FURNACE_BATCH=25;
  /* (Ryan 2026-10-16) every furnace runs its own batch of up to 25 bars: one furnace smelting doesn't make the others look
     busy, and with 3 furnaces you can smelt 75 at once. S.smeltJobs[i] is furnace i's batch (or null). */
  function _sj(){ var J=S.smeltJobs||(S.smeltJobs=[]); var n=Math.max(1,Math.min(FURNACE_MAX,S.furnaces||1)); while(J.length<n) J.push(null); return J; }
  function _anySmelting(){ return _sj().some(function(j){ return !!j; }); }
  function _furnaceBusy(i){ return !!_sj()[i]; }
  function _finishDueSmelts(nowMs, quiet){ var J=_sj(), done=0;
    for(var i=0;i<J.length;i++){ var j=J[i]; if(j && nowMs>=j.readyAt){ J[i]=null; finishSmeltJob(j); addXp(j.count*3); done+=j.count; } }
    if(done){ persist(); try{ S.hud.refresh(); }catch(_){} if(!quiet) S.hud.msg('🔥 Smelting done — '+done+' bar'+(done>1?'s':'')+' cooling on the table beside the furnace. Walk over and collect them!'); }
    return done; }
  function furnaceLimit(){ var L=S.level||1; return L>=10?3:L>=5?2:1; }
  /* (bug report 2026-10-19) clay picked up as an item (bought, imported or carried) sits in the backpack / bank vault,
     not in the dig counter — count all of it for building, and use the dug clay first. */
  function _clayHave(){ return (S.clay||0)+((S.inventory&&S.inventory.clay)||0)+((S.vault&&S.vault.clay)||0); }
  function _useClay(n){ var a=Math.min(n,S.clay||0); S.clay-=a; n-=a;
    if(n>0&&S.inventory&&S.inventory.clay){ var b=Math.min(n,S.inventory.clay); S.inventory.clay-=b; if(!S.inventory.clay) delete S.inventory.clay; S.invCount=countMap(S.inventory); n-=b; }
    if(n>0&&S.vault&&S.vault.clay){ var c=Math.min(n,S.vault.clay); S.vault.clay-=c; if(!S.vault.clay) delete S.vault.clay; n-=c; } return n<=0; }
  function buildFurnace(){ var maxF=furnaceLimit();
    if(S.furnaces>=maxF){ S.hud.msg('🔥 Furnace limit at level '+S.level+' is '+maxF+' — level up to build more'); return; }
    if(_clayHave()<5){S.hud.msg('Need 5 clay to build a furnace — you have '+_clayHave()+' (dig the pit — clay seams appear below 2m — or buy clay from the merchant)');return;} _useClay(5); S.furnaces++; S.furnaceBuilt=true; if(S.furnaceBody)setGhost(S.furnaceBody,false); if(S.furnaces>1) _addExtraFurnaceMesh(S.furnaces-1); S.hud.refresh(); persist(); S.hud.msg('🔥 Furnace built! Now smelt ore into bars.'); openBuilding('furnace'); }

  /* Bank — sell bars (base metals 2×; gold & silver bars are worth their metal +10% for refining, a melted nugget +0) */
  function _barMult(k){ var m={copper:1.1,goldflk:1.1,goldvein:1.1,silver:1.1,platinum:1.1,goldnug:1.0}[k]; return m==null?2:m; }
  function sellBars(only, n){
    if(S._sellingBars){S.hud.msg('⏳ Sale in progress…');return;}
    if(S.barsCount===0){S.hud.msg('No bars to sell — smelt ore at the furnace');return;}
    S._sellingBars=true;
    var items=Object.keys(S.bars).filter(function(id){ return (S.bars[id]||0)>0 && (!only||id===only); }).map(function(id){ return {mineralId:id,count:only&&n?Math.min(n,S.bars[id]):S.bars[id]}; });
    var snap=items.reduce(function(s,it){return s+it.count;},0);
    if(!snap){ S._sellingBars=false; S.hud.msg('No bars of that kind'); return; }
    getToken().then(function(token){ return post('mine-settle',{plotId:S.profile.plotId,region:S.profile.region,mineralScore:S.profile.mineralScore,items:items,mode:'bars',level:S.level},token); })
    .then(function(r){
      // mine-settle already returns energy NET of the 8% assay fee + level multiplier.
      // Only the offline fallback (server unreachable) needs the fee/level applied locally.
      if(!r||!r.ok){ S.hud.msg('❌ '+((r&&(r.error||r.reason))||'Bar sale rejected — try again')); return; }
      var credited=Math.round(r.credited*100)/100;
      _serverCredited(r, credited); S.earnedTotal+=credited+Math.max(0,Number(r.banked)||0); creditServer(credited,'bar-sale'); addXp(snap*2);
      items.forEach(function(it){ var nb=r.accepted?Math.min(it.count,Number(r.accepted[it.mineralId])||0):it.count; S.bars[it.mineralId]=Math.max(0,(S.bars[it.mineralId]||0)-nb); if(!S.bars[it.mineralId]) delete S.bars[it.mineralId]; }); S.barsCount=countMap(S.bars); S.hud.refresh(); persist();
      _noteSellReserve(r);
      S.hud.msg(_saleMsg(r, snap+' bars', credited).replace('💰','🧱')); openBuilding('sellscreen');
    }).catch(function(){ S.hud.msg('Bank sale failed'); }).then(function(){ S._sellingBars=false; });
  }

  /* General store — upgrades */
  function buyUpgrade(kind){
    var u=UPGRADES[kind], tier=S.upgrades[kind];
    if(tier>=u.max){ S.hud.msg('Max tier reached'); return; }
    var cost=EP(u.cost(tier));
    if(playerEnergy()<cost){ S.hud.msg('Need ⚡'+cost+' Energy'); return; }
    _localEnergy-=cost; _tmBk('Camp upgrade: '+kind, -cost); S.upgrades[kind]++;
    S.staminaMax=staminaMax(); S.backpackCap=backpackCap();
    S.hud.refresh(); persist(); S.hud.msg(u.label+' upgraded to tier '+S.upgrades[kind]); openBuilding('store');
  }
  function workerCap(){ return Math.min(CREW.MAX_WORKERS, 2 + S.houses*2); }   // 2 workers camp by the fire; each bunkhouse adds 2 beds
  /* Hiring gets harder as the crew grows (Ryan 2026-10-13): worker #n costs HIRE_COST×n Energy, and past 10 workers
     the price climbs 45% per head and the train takes longer to bring them (hours → days). */
  /* Producer pricing (Ryan 2026-10-14): a worker should pay for himself over MONTHS of play, not hours. A miner nets
     roughly 50–300 ⚡/day (idle + active play, depending on the reward multiplier and how much you play), so worker #n
     costs 200·n^1.25 ⚡: #1 200 · #2 480 · #5 1.5k · #10 3.6k · #20 8.5k · #30 14k · #40 20k (× the price index).
     The first few are cheap so a new camp gets going fast; each one after that is a real goal. */
  function workerPriceMult(){ try{ var e=global.cfgGame&&global.cfgGame.getState&&global.cfgGame.getState().economy; var m=e&&Number(e.workerPriceMult); return m>0?Math.max(0.3,Math.min(3,m)):1; }catch(_){ return 1; } }   // daily auto-tuner (admin Economy lab)
  function hireCost(n){ return EP(Math.round(200*Math.pow(Math.max(1,n),1.25)*workerPriceMult())); }   // retention sim (scripts/retention-sim.mjs): best 90-day retention with months-long growth
  function hireTrainMs(n){ return Math.max(1, Math.min(40, n||1))*60000; }   // Ryan 2026-10-14: worker #n arrives in n minutes (worker #1 = 1 min … #40 = 40 min, never longer)
  /* Bunkhouses: materials + gold wages + Energy, and two of your miners/jewelers stop mining to build it. */
  function houseCost(h){ return { wood:10, bars:2, gold:1000, tm:EP(20), mins:Math.min(300, 15*(h+1)) }; }   // same materials + a small wage every time; only the build time grows (15 min … 5 h)
  function _fmtDur(ms){ var m=Math.ceil(ms/60000); return m<60?m+' min':m<1440?Math.round(m/60*10)/10+' h':Math.round(m/1440*10)/10+' days'; }

  /* ═══ VISIBLE WORKER ECONOMY (Ryan 2026-07-07) ═══════════════════════════════
   * Miner NPCs are real economic actors with the SAME mining mechanics as the
   * player: walk to the pit → 10 arm swings per dig → the dig deforms the sand,
   * kicks dust/rubble, and rolls the same mineral table → ore goes in their
   * satchel → at capacity they walk to the BANK and deposit → the deposit value
   * accrues to the camp (settled server-side with the next assay batch) and their
   * lifetime earnings float above their head. Digging costs THEM energy; when
   * spent they walk to a bunkhouse behind the train tracks and rest. Wages are
   * paid from the SHARED camp Energy balance — no balance, no work. */
  var WORKER_SWINGS_PER_DIG=10, WORKER_CARRY_CAP=4, WORKER_ENERGY_MAX=100,
      WORKER_ENERGY_PER_DIG=6, WORKER_WAGE_RATE=0.10, WORKER_REST_SECS=45,
      DRILL_LOWER_SECS=2.9, DRILL_DRILL_SECS=2.4, DRILL_RAISE_SECS=2.7, DRILL_CARRY_CAP=6;
  function _workerLedger(wi){ if(!S.workerLedger)S.workerLedger={}; var L=S.workerLedger[wi];
    if(!L){ L=S.workerLedger[wi]={earned:0,energy:WORKER_ENERGY_MAX,deposits:0,wagePaid:0}; } return L; }
  // a seat on the ring around the campfire (-2.6, half+3.2), facing the flames
  var WORKER_STATUS={
    toPit:['🚶','Heading to a fresh patch','Walking to an undug patch of the sand pit.'],
    dig:['⛏️','Digging','Shovelling sand — every 10 scoops he turns over a patch and keeps any ore he finds.'],
    pickup:['💎','Gathering ore','Crouching to pick up ore he just uncovered.'],
    toBank:['🏦','Taking ore to the bank','His satchel is full or he is tired — carrying his finds to the bank.'],
    deposit:['🏦','Banking ore','Handing his finds to the teller. His wage comes out of the haul; the rest is yours.'],
    toRest:['🥱','Going to rest','Low on energy — heading to the {bed} to recover.'],
    rest:['😴','Sleeping in the bunkhouse','Recovering energy in the bunkhouse (fastest rest).'],
    restFire:['🔥','Resting by the campfire','Warming up by the campfire until his energy is full again. Build a bunkhouse (Train Conductor) for faster rest.'],
    idleOut:['⏸️','Finding new ground','The sand pit is mined out. He moves on to the rock mine (the crew pries the planks off with 10 🪵), then the crystal mine for members, and otherwise switches to running a drill.'],
    toRock:['⛰️','Heading into the rock mine','The sand pit is mined out — he is moving on to the rock mine.'],
    inRock:['⛏️','Working the rock mine','Down in the rock mine picking at the seam (one haul a minute). He comes back up to bank his finds and rest.'],
    leaveRock:['⛰️','Coming out of the rock mine','Climbing out with his finds.']
  };
  var WORKER_STATUS_CRYSTAL={ toRock:['💎','Heading into the crystal mine','The rock mine is worked out — he is going down into the crystal cavern.'],
    inRock:['💎','Working the crystal mine','Down in the crystal cavern picking gem rough (one haul a minute). He comes back up to bank his finds and rest.'],
    leaveRock:['💎','Coming out of the crystal mine','Climbing out of the crystal cavern with his finds.'],
    queue:['🧍','Waiting in line at the bank','Lining up at the bank\'s front door to hand in his finds.'] };
  function _workerStatus(W){ var st=(W.ai&&W.ai.state)||'toPit', d=(W.ai&&W.ai.seam==='crystal'&&WORKER_STATUS_CRYSTAL[st])||(W._inQueue&&WORKER_STATUS_CRYSTAL.queue)||WORKER_STATUS[st]||['•',st,''];
    return {icon:d[0], short:d[1], long:d[2].replace('{bed}', S.houses>0?'bunkhouse':'campfire')}; }
  function _workerTicker(W,wi,now){
    var L=_workerLedger(wi), ai=W.ai||{}, st=_workerStatus(W);
    var items=[st.icon+' '+st.short, '⚡ '+Math.round(L.earned)+' earned', '🔋 '+Math.round(L.energy)+'% energy', '🎒 '+(ai.carry||0)+'/'+(WORKER_CARRY_CAP+Math.round(jfx('carry')))+' ore'];
    return items[Math.floor((now/2200)+wi)%items.length];
  }
  function openWorkerPanel(wi){
    var W=S.workerNpcs[wi]; if(!W) return; S._workerPanel=wi;
    var b=S.el.panelBody, L=_workerLedger(wi), ai=W.ai||{}, st=_workerStatus(W), en=Math.round(L.energy);
    try{ _syncWorkerRoles(); }catch(_){}
    var RN={mine:'⛏️ Sand-pit miner',drill:'🛠️ Drill hand',jeweler:'💍 Jeweler',idle:'😴 Unassigned'}, myRole=(S.workerRoles&&S.workerRoles[wi])||'idle';
    S.el.panelTitle.textContent='👷 Worker '+(wi+1)+' — '+(RN[myRole]||myRole).replace(/^\S+ /,'');
    var bar=function(p,c){ return '<div style="height:10px;background:#2a2320;border-radius:6px;overflow:hidden;margin:4px 0 10px;"><div style="height:100%;width:'+Math.max(0,Math.min(100,p))+'%;background:'+c+';"></div></div>'; };
    b.innerHTML='<div style="font-size:15px;font-weight:800;color:#ffd86b;margin-bottom:4px;">'+st.icon+' '+st.short+'</div>'
      +'<div style="color:#bbb;font-size:13px;margin-bottom:10px;">'+st.long+'</div>'
      +'<div style="font-size:12px;color:#9effc2;">🔋 Energy '+en+'%</div>'+bar(en, en<25?'#d9534f':'#2f9e5a')
      +'<div style="font-size:12px;color:#ffd86b;">🎒 Satchel '+(ai.carry||0)+' / '+(WORKER_CARRY_CAP+Math.round(jfx('carry')))+' ore (worth ⚡'+Math.round(ai.carryVal||0)+')</div>'+bar((ai.carry||0)/(WORKER_CARRY_CAP+Math.round(jfx('carry')))*100,'#c9a24a')
      +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12px;margin:6px 0 10px;">'
      +'<div style="background:#1b1814;padding:8px;border-radius:8px;">⚡ Earned for you<br><span style="font-size:15px;">'+_mIn('⚡'+Math.round(L.earned))+'</span></div>'
      +'<div style="background:#1b1814;padding:8px;border-radius:8px;">💵 Wages kept<br><span style="font-size:15px;">'+_mOut('⚡'+Math.round(L.wagePaid||0))+'</span></div>'
      +'<div style="background:#1b1814;padding:8px;border-radius:8px;">🏦 Bank trips<br><b style="font-size:15px;">'+(L.deposits||0)+'</b></div>'
      +'<div style="background:#1b1814;padding:8px;border-radius:8px;">'+((S.reserve||0)>0?'⛏️ Sand left in pit<br><b style="font-size:15px;">'+(S.reserve||0):'⛰️ Rock seam left<br><b style="font-size:15px;">'+(S.rockReserve==null?'—':S.rockReserve))+'</b></div></div>'
      +'<div style="color:#8a8;font-size:11px;">Wages ('+Math.round((WORKER_WAGE_RATE*(1+jfx('wage')))*100)+'%) come out of each haul, so workers always bring in more than they cost.</div>';
    var mk=function(txt,fn){ var x=document.createElement('button'); x.textContent=txt; x.style.cssText='display:block;width:100%;margin:8px 0 0;padding:11px;border:0;border-radius:10px;background:#2b3350;color:#fff;font-weight:700;cursor:pointer;'; x.onclick=fn; b.appendChild(x); };
    if(ai.state==='rest'||ai.state==='restFire'||ai.state==='toRest'){ mk('⛏️ Back to work now', function(){ ai.state=(S.reserve||0)>0?'toPit':'idleOut'; openWorkerPanel(wi); }); }
    else if(ai.state!=='idleOut'){ mk('🔥 Send to rest', function(){ if(W.g&&!W.g.visible){ W.g.visible=true; var pe2=S.buildings&&S.buildings.portal; if(pe2){ var po2=_bLocal(pe2,0,1.6); W.g.position.x=po2.x; W.g.position.z=po2.z; } } ai.state=(ai.carry>0)?'toBank':'toRest'; ai.after=null; openWorkerPanel(wi); }); }
    // Assign this worker's job (Ryan 2026-10-13). Manual picks hold for 30 min before the crew planner rebalances.
    var jb=document.createElement('div'); jb.style.cssText='margin-top:12px;border-top:1px solid #333;padding-top:10px;';
    jb.innerHTML='<div style="font-size:12px;color:#ffd86b;font-weight:700;margin-bottom:6px;">Assign job</div>';
    var row=document.createElement('div'); row.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:6px;'; jb.appendChild(row);
    ['mine','drill','jeweler','idle'].forEach(function(role){
      var x=document.createElement('button'), cur=role===myRole, why='';
      if(role==='jeweler' && !cur && (S.workerJobs.jeweler||0)>=JEWELER_SEATS) why='benches full ('+JEWELER_SEATS+')';
      if(role==='drill' && !cur && !(S.drill>0)) why='build a drill first';
      if(role==='drill' && !cur && S.drill>0 && (S.workerJobs.drill||0)>=_drillSeats()) why='all '+_drillSeats()+' seats taken';
      x.textContent=(RN[role]||role)+(cur?' ✓':''); x.title=why; x.disabled=cur||!!why;
      x.style.cssText='padding:9px 6px;border:0;border-radius:9px;font-size:12px;font-weight:700;cursor:'+(x.disabled?'default':'pointer')+';color:#fff;background:'+(cur?'#2f9e5a':(why?'#2a2a2a':'#2b3350'))+';opacity:'+(why?0.55:1)+';';
      x.onclick=function(){ var J=S.workerJobs; if(myRole!=='idle') J[myRole]=Math.max(0,(J[myRole]||0)-1); if(role!=='idle') J[role]=(J[role]||0)+1;
        S.workerRoles[wi]=role; S._roleSig=null; S.manualJobs=true; _syncWorkerRoles(); try{ persist(); S.hud.refresh(); }catch(_){}
        S.hud.msg('👷 Worker '+(wi+1)+' is now: '+(RN[role]||role)); openWorkerPanel(wi); };
      row.appendChild(x); if(why){ x.insertAdjacentHTML('afterend',''); }
    });
    b.appendChild(jb);
    S.el.panel.style.display='block'; _panelShown();
  }
  function _campfireSeat(wi){ var h=(S.gridInfo&&S.gridInfo.half)||5.6, cx=-2.6, cz=h+3.2, a=-1.9+wi*1.1, r=1.55;
    var x=cx+Math.cos(a)*r, z=cz+Math.sin(a)*r; return {x:x, z:z, face:Math.atan2(cx-x, cz-z)}; }
  function _bunkhousePos(){ var h=(S.gridInfo&&S.gridInfo.half)||5.6; return {x:-(h+5), z:-(h+17)}; } // behind the train tracks
  /* Drones land on the bank roof to deposit (Ryan 2026-10-13). */
  function _bankRoofPos(){ var b=S.buildings&&S.buildings.bank, h=(S.gridInfo&&S.gridInfo.half)||5.6;
    if(!b) return {x:0,y:6.2,z:-(h+11)};
    var top=b.position.y+((b.userData&&b.userData.h)||5.8)+0.35;
    try{ var bb=new THREE.Box3().setFromObject(b); if(isFinite(bb.max.y)) top=bb.max.y+0.3; }catch(_){}
    return {x:b.position.x,y:top,z:b.position.z}; }
  function _bankApproachPos(){ var b=S.buildings&&S.buildings.bank, h=(S.gridInfo&&S.gridInfo.half)||5.6;
    if(b && b.userData.foot){ var fp=_bLocal(b,0,b.userData.foot.hd+2.4); return {x:fp.x,z:fp.z}; }   // front steps, not inside the walls
    return b?{x:b.position.x,z:b.position.z+2.0}:{x:0,z:-(h+9)}; }
  /* ═══ MINE-COMPLETE CELEBRATION (Ryan 2026-07-07) ════════════════════════════
   * Full-screen confetti + fireworks overlay when a mine tier is exhausted —
   * a real achievement moment, not just a HUD toast. */
  function celebrateMineComplete(title,subtitle,nextHint){
    try{
      var old=document.getElementById('cfg-mine-celebrate'); if(old) old.remove();
      var ov=document.createElement('div'); ov.id='cfg-mine-celebrate';
      ov.style.cssText='position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(4,8,18,0.72);backdrop-filter:blur(3px);overflow:hidden;';
      // Confetti: 90 pieces, CSS-animated fall + sway
      if(!document.getElementById('cfg-celebrate-css')){
        var st=document.createElement('style'); st.id='cfg-celebrate-css';
        st.textContent='@keyframes cfgConfFall{0%{transform:translateY(-6vh) rotate(0deg)}100%{transform:translateY(108vh) rotate(720deg)}}'
          +'@keyframes cfgCardPop{0%{transform:scale(0.4);opacity:0}60%{transform:scale(1.06);opacity:1}100%{transform:scale(1)}}'
          +'@keyframes cfgFw{0%{transform:scale(0);opacity:1}70%{opacity:0.9}100%{transform:scale(1);opacity:0}}';
        document.head.appendChild(st);
      }
      var colors=['#ffd700','#39c0ff','#ff5f6d','#7cff6b','#c79bff','#ff9d3a','#fff'];
      for(var i=0;i<90;i++){ var c=document.createElement('div');
        c.style.cssText='position:absolute;top:-6vh;left:'+(Math.random()*100)+'vw;width:'+(6+Math.random()*8)+'px;height:'+(10+Math.random()*10)+'px;'
          +'background:'+colors[i%colors.length]+';opacity:0.95;border-radius:2px;'
          +'animation:cfgConfFall '+(2.4+Math.random()*2.6)+'s linear '+(Math.random()*1.6)+'s infinite;';
        ov.appendChild(c); }
      // Fireworks: expanding radial bursts
      for(var f=0;f<6;f++){ (function(fi){ setTimeout(function(){
        if(!document.body.contains(ov))return;
        var fw=document.createElement('div'), fx=10+Math.random()*80, fy=12+Math.random()*50, fc=colors[fi%colors.length];
        fw.style.cssText='position:absolute;left:'+fx+'vw;top:'+fy+'vh;width:26vmin;height:26vmin;margin:-13vmin 0 0 -13vmin;border-radius:50%;pointer-events:none;'
          +'background:radial-gradient(circle,'+fc+' 0%,'+fc+'55 18%,transparent 62%);animation:cfgFw 1.15s ease-out forwards;';
        ov.appendChild(fw); setTimeout(function(){ fw.remove(); },1300);
      }, 250+fi*450); })(f); }
      var card=document.createElement('div');
      card.style.cssText='position:relative;max-width:min(480px,88vw);text-align:center;padding:34px 30px;border-radius:18px;'
        +'background:linear-gradient(160deg,#101a2e,#1a1230);border:1px solid rgba(255,215,0,0.55);box-shadow:0 0 60px rgba(255,215,0,0.25),0 20px 60px rgba(0,0,0,0.6);'
        +'animation:cfgCardPop 0.55s cubic-bezier(.2,1.4,.4,1) both;color:#fff;font-family:inherit;';
      card.innerHTML='<div style="font-size:52px;line-height:1;">🎆⛏️🎆</div>'
        +'<div style="font-size:26px;font-weight:900;margin:12px 0 6px;color:#ffd700;text-shadow:0 0 18px rgba(255,215,0,0.6);">'+title+'</div>'
        +'<div style="font-size:14px;color:#cdd6e4;margin-bottom:6px;">'+subtitle+'</div>'
        +(nextHint?'<div style="font-size:13px;color:#7ce0ff;margin-bottom:16px;">'+nextHint+'</div>':'')
        +'<button id="cfg-celebrate-ok" style="margin-top:8px;padding:12px 34px;border:0;border-radius:12px;font-weight:800;font-size:15px;cursor:pointer;'
        +'background:linear-gradient(90deg,#ffd700,#ff9d3a);color:#1a1230;box-shadow:0 6px 18px rgba(255,157,58,0.4);">Onward! ⛏️</button>';
      ov.appendChild(card);
      document.body.appendChild(ov);
      var btn=card.querySelector('#cfg-celebrate-ok');
      if(btn) btn.onclick=function(){ ov.remove(); };
      setTimeout(function(){ if(document.body.contains(ov)) ov.remove(); },12000); // auto-dismiss
    }catch(e){}
  }

  function _workerOreFx(m,x,z){ try{ var THREE=S.THREE;
    var n=new THREE.Mesh(new THREE.IcosahedronGeometry(0.16,0), new THREE.MeshStandardMaterial({color:m.color,metalness:0.5,roughness:0.4,emissive:m.color,emissiveIntensity:0.4}));
    n.position.set(x+(Math.random()-0.5)*0.4, terrainHeightAt(x,z)+0.32, z+(Math.random()-0.5)*0.4);
    S.scene.add(n); setTimeout(function(){ try{ if(S&&S.scene) S.scene.remove(n); }catch(e){} },1100); }catch(e){} }
  function _drillGroundNuggets(){
    return (S.nuggets||[]).filter(function(n){ return !!(n&&n.userData&&n.userData.fromDrill); });
  }
  function _spawnDrillCycleOreDrops(oreMap,di){
    if(!oreMap) return 0;
    var dp=_drillPos(di||0);
    var total=0;
    Object.keys(oreMap).forEach(function(id){
      var cnt=oreMap[id]||0, mineral=CATALOG[id];
      if(!mineral||cnt<=0) return;
      S.drillOre[id]=(S.drillOre[id]||0)+cnt;
      for(var k=0;k<cnt;k++){
        var ang=Math.random()*Math.PI*2, r=1.1+Math.random()*1.35;
        var bx=dp.x+Math.cos(ang)*r, bz=dp.z+Math.sin(ang)*r, by=terrainHeightAt(bx,bz)+0.22;
        var n=new S.THREE.Mesh(new S.THREE.IcosahedronGeometry(0.2,0), new S.THREE.MeshStandardMaterial({color:mineral.color,metalness:0.5,roughness:0.35,emissive:mineral.color,emissiveIntensity:0.25}));
        n.position.set(bx,by,bz); n.castShadow=true;
        n.userData={mineral:mineral,spin:Math.random()*0.05+0.02,born:performance.now(),baseY:by,fromDrill:true,drillIdx:di||0};
        S.scene.add(n); S.nuggets.push(n);
      }
      total+=cnt;
    });
    if(total>0){ S.hud.msg('⛏️ Drill '+((di||0)+1)+' cycle complete — '+total+' ore surfaced around it.'); persist(); }
    return total;
  }
  function _collectDrillNuggetToCarry(n,ai){
    if(!n||!n.userData||!n.userData.mineral||!ai) return false;
    var id=n.userData.mineral.id, val=(CATALOG[id]&&CATALOG[id].value)||1;
    ai.carry=(ai.carry||0)+1; ai.carryVal=(ai.carryVal||0)+val;
    if(S.drillOre&&S.drillOre[id]>0){ S.drillOre[id]--; if(!S.drillOre[id]) delete S.drillOre[id]; }
    S.scene.remove(n);
    S.nuggets=S.nuggets.filter(function(x){ return x!==n; });
    return true;
  }
  function _drillWorkerAiTick(W,wi,dt,now){
    var L=_workerLedger(wi), g=W.g, DI=_drillIdxOf(wi);
    if(!W.ai) W.ai={state:'toDrill',pause:0,carry:0,carryVal:0,targetNugget:null,drillIdx:DI};
    // (Ryan 2026-10-15) every drill has its own crew, lever and cycle — moved to another drill → walk over there
    if(W.ai.drillIdx!==DI){ var oD=W.ai.drillIdx; if(oD!=null && _leverOf(oD)===wi) _setLever(oD,null); W.ai.drillIdx=DI; W.drillIdx=DI;
      if(/^(lower|drillDown|raise|queue)$/.test(W.ai.state)){ if(oD!=null && W.ai.state!=='queue') _resetDrillCycle(oD); W.ai.paid=false; W.ai.state='toDrill'; } }
    W.drillIdx=DI;
    var ai=W.ai, cycle=_drillCycleOf(DI), moving=false, task='idle';
    function moveTo(tx,tz,speed){ var dx=tx-g.position.x,dz=tz-g.position.z,d=Math.hypot(dx,dz);
      if(d>0.18){ var s=Math.min(d,dt*(speed||1.2)*(1+jfx('speed'))); g.position.x+=dx/d*s; g.position.z+=dz/d*s; g.rotation.y=Math.atan2(dx,dz); moving=true; return false; } return true; }
    function nearestDrillNugget(){
      var all=_drillGroundNuggets(), mine=all.filter(function(n){ return (n.userData.drillIdx||0)===DI; }), list=mine.length?mine:all, best=null, bd=Infinity;
      for(var i=0;i<list.length;i++){ var n=list[i], dx=n.position.x-g.position.x, dz=n.position.z-g.position.z, d2=dx*dx+dz*dz; if(d2<bd){ bd=d2; best=n; } }
      return best;
    }
    function setCycleHome(){
      cycle.phase='home'; cycle.timer=0; cycle.active=false; cycle.leverZ=-0.5; cycle.bitDepth=0;
    }
    // One lever per drill, one operator. The drill's other hand queues behind the lever; when the operator
    // walks off with the ore, the next in line steps up.
    var LEVER_STATES={toDrill:1,lower:1,drillDown:1,raise:1};
    function leverOwnerValid(){ var o=_leverOf(DI); if(o==null) return false; var ow=S.workerNpcs[o]; return !!(ow && ow.ai && LEVER_STATES[ow.ai.state] && _isDrillHand(o) && _drillIdxOf(o)===DI); }
    if(ai.state==='toDrill' && _leverOf(DI)!==wi){
      if(leverOwnerValid()) ai.state='queue'; else _setLever(DI,wi);
    }
    switch(ai.state){
      case 'queue': {
        if(!leverOwnerValid()){ _setLever(DI,wi); ai.state='toDrill'; break; }
        // my place in line among this drill's waiting hands
        var waiting=[]; for(var qi=0;qi<S.workerNpcs.length;qi++){ var qw=S.workerNpcs[qi]; if(qw&&qw.ai&&qw.ai.state==='queue'&&_isDrillHand(qi)&&_drillIdxOf(qi)===DI) waiting.push(qi); }
        var rank=Math.max(0,waiting.indexOf(wi)), dq=_drillAnchor(DI), dpos=_drillPos(DI);
        var spot = rank===0 ? {x:dpos.x-0.95, z:dpos.z+1.32, face:Math.PI} : {x:dq.x+0.1, z:dq.z+0.95*rank, face:Math.PI};
        if(moveTo(spot.x,spot.z,1.1)){ g.rotation.y+= (spot.face-g.rotation.y)*Math.min(1,dt*4); task = rank===0 ? 'pickup' : 'idle'; }
        break; }
      case 'toDrill': {
        var da=_drillAnchor(DI);
        if(moveTo(da.x,da.z,1.18)){ g.rotation.y=da.face; var lSecs=DRILL_LOWER_SECS+Math.min(8,(S.drillRunCount||0)*0.45); ai.state='lower'; cycle.phase='lower'; cycle.timer=lSecs; cycle.lowerSecs=lSecs; cycle.active=true; }
        break; }
      case 'lower': {
        task='drill'; ai.pause=Math.max(0,(ai.pause||0)-dt);
        if((S.fuel||0)<=0.01){ setCycleHome(); ai.paid=false; ai.state='waitFuel'; break; }
        var cycleWage=Math.max(1,Math.ceil((S.drill||1)*0.8));
        var loopOil=Math.max(0.35,0.35*(S.drill||1));
        // the drill crew's wage is no longer paid up front: it comes out of the ore they bank (never more than a quarter of it)
        if(!ai.paid){ S.fuel=Math.max(0,(S.fuel||0)-loopOil); ai.wageDue=(ai.wageDue||0)+cycleWage; ai.paid=true; persist(); }
        cycle.timer=Math.max(0,cycle.timer-dt);
        var _lSecs=cycle.lowerSecs||DRILL_LOWER_SECS;
        var p=1-(cycle.timer/_lSecs);
        cycle.leverZ=-0.5+p*0.26;
        cycle.bitDepth=p*1.05;
        if(cycle.timer<=0){ ai.state='drillDown'; cycle.phase='drilling'; cycle.timer=DRILL_DRILL_SECS; }
        break; }
      case 'drillDown':
        task='drill';
        cycle.timer=Math.max(0,cycle.timer-dt);
        cycle.leverZ=-0.24+Math.sin(now*0.0032)*0.03;
        cycle.bitDepth=1.05;
        if(cycle.timer<=0){ var rSecs=DRILL_RAISE_SECS+Math.min(8,(S.drillRunCount||0)*0.45); ai.state='raise'; cycle.phase='raise'; cycle.timer=rSecs; cycle.raiseSecs=rSecs; }
        break;
      case 'raise':
        task='drill';
        cycle.timer=Math.max(0,cycle.timer-dt);
        var _rSecs=cycle.raiseSecs||DRILL_RAISE_SECS;
        var up=cycle.timer/_rSecs;
        cycle.leverZ=-0.5+(1-up)*0.26;
        cycle.bitDepth=up*1.05;
        if(cycle.timer<=0){
          setCycleHome();
          ai.paid=false;
          S.drillRunCount=(S.drillRunCount||0)+1;
          var oreCount=Math.max(1,Math.round((S.drill||1)*(0.8+((S.cond&&S.cond.drill||100)/200))));
          var oreMap={}, drillDepth=_drillDepthNow(), rr=mulberry32(hashSeed('drill-cycle|'+S.profile.plotId+'|'+wi+'|'+DI+'|'+Math.floor(now/1000)));
          // The drill keeps boring deeper: sand pit → rock seam (once the pit is mined out) → the
          // crystal horizon for members (once the rock seam is exhausted). Each piece it brings up
          // comes out of that horizon's reserve, so the drill also works the mine down.
          var dStage=_drillStage();
          for(var di=0;di<oreCount;di++){
            var dm=null;
            if(dStage==='crystal'){ var gp=GEM_MINE_RAW_IDS.filter(function(id){ return CATALOG[id]; }); dm=CATALOG[gp[Math.floor(rr()*gp.length)]]; if((S.gemReserve||0)>0) S.gemReserve=Math.max(0,S.gemReserve-1); }
            else if(dStage==='rock'){ dm=rr()<0.25?CATALOG[ROUGH_GEM_IDS[Math.floor(rr()*ROUGH_GEM_IDS.length)]]:rollDig(S.profile,Math.max(drillDepth,ROCK_UNLOCK_DEPTH+2),rr); if((S.rockReserve||0)>0) S.rockReserve=Math.max(0,S.rockReserve-1); }
            else { dm=rollDig(S.profile,drillDepth,rr); if((S.reserve||0)>0) S.reserve=Math.max(0,S.reserve-1); }
            if(dm&&dm.id!=='gravel') oreMap[dm.id]=(oreMap[dm.id]||0)+1; }
          S._drillStageNow=dStage;
          _spawnDrillCycleOreDrops(oreMap,DI);
          if(_leverOf(DI)===wi) _setLever(DI,null);     // hand the lever to the next worker in line
          ai.state='toCollect';
        }
        break;
      case 'toCollect': {
        var n0=nearestDrillNugget();
        if(!n0 && countMap(S.drillOre||{})>0){ _spawnDrillOreNuggets(); n0=nearestDrillNugget(); }
        if(!n0){ ai.state=ai.carry>0?'toBank':'toDrill'; break; }
        ai.targetNugget=n0; ai.state='collect';
        break; }
      case 'collect': {
        var n=ai.targetNugget;
        if(!n || !n.parent){ ai.targetNugget=null; ai.state='toCollect'; break; }
        if(moveTo(n.position.x,n.position.z,1.3)) _collectDrillNuggetToCarry(n,ai);
        if((ai.carry||0)>=DRILL_CARRY_CAP){ ai.targetNugget=null; ai.state='toBank'; }
        else if(!nearestDrillNugget() && countMap(S.drillOre||{})<=0){ ai.targetNugget=null; ai.state=ai.carry>0?'toBank':'toDrill'; }
        break; }
      case 'toBank': { if(_bankWalk(W,wi,moveTo,1.3)){ ai.state='deposit'; ai.pause=1.1; } break; }
      case 'deposit':
        ai.pause-=dt;
        if(ai.pause<=0){
          var v=Math.max(0,Math.round(ai.carryVal||0));
          if(v>0){ v=Math.round(v*marketMult()); var dw=Math.min(ai.wageDue||0, Math.floor(v*COST_SHARE_MAX)), dn=v-dw; L.wagePaid=(L.wagePaid||0)+dw; if(dn>0) _creditLive(dn,'drill'); L.earned=(L.earned||0)+dn; L.deposits=(L.deposits||0)+1; S.hud.msg('🏦 Drill worker '+(wi+1)+' banked ore worth ⚡'+v+(dw?' — ⚡'+dw+' wages & oil, ⚡'+dn+' to you':'')); persist(); S.hud.refresh(); }
          ai.wageDue=0; ai.carry=0; ai.carryVal=0; ai.state='toDrill';
        }
        break;
      case 'waitFuel':
        if(_leverOf(DI)===wi) _setLever(DI,null);
        if((S.fuel||0)>0.01){ if(S._fuelRunner===wi) S._fuelRunner=null; ai.state='toDrill'; break; }
        // Ryan 2026-10-13: drill hands keep their own drills fuelled — one of them runs to the oil rig, pumps oil,
        // refines it at a furnace (2 oil + 1 wood → 3 fuel; no wood → he chops a tree first, or waits for one to regrow) and the crew goes back to drilling.
        if(S._fuelRunner==null || !S.workerNpcs[S._fuelRunner] || !S.workerNpcs[S._fuelRunner].ai || !/^fuel/.test(S.workerNpcs[S._fuelRunner].ai.state||'')){
          if((S.oil||0)>=2 && S.furnaces){ S._fuelRunner=wi; ai.state='fuelToFurnace'; }
          else if(S.oilRig>0 && S.buildings && S.buildings.oilrig){ S._fuelRunner=wi; ai.state='fuelToRig'; } }
        break;
      case 'fuelToRig': { var rp=S.buildings.oilrig.position; if(moveTo(rp.x-1.6, rp.z+1.4, 1.3)){ ai.state='fuelPump'; ai.pause=6; } break; }
      case 'fuelPump': ai.pause-=dt; task='idle';
        if(ai.pause<=0){ var got=2*Math.max(1,S.oilRig||1); S.oil=(S.oil||0)+got; S.hud.msg('🛢️ Drill worker '+(wi+1)+' pumped '+got+' oil at the rig — off to refine it'); ai.state=S.furnaces?'fuelToFurnace':'waitFuel'; if(!S.furnaces) S._fuelRunner=null; persist(); }
        break;
      case 'fuelToTree': {   // no wood for refining → chop a grown tree; if every tree is a stump, wait for one to regrow
        var tr=ai.tree; if(!tr || !tr.userData || tr.userData.stump || !(tr.userData.wood>0)){ tr=ai.tree=_nearestChoppableTree(g.position); }
        if(!tr){ task='idle'; if(!ai._treeMsgAt || Date.now()-ai._treeMsgAt>120000){ ai._treeMsgAt=Date.now(); S.hud.msg('🌲 Drill worker '+(wi+1)+' needs wood to refine fuel but every tree is a stump — waiting for one to regrow. Plant 🌱 saplings so your crews never run dry.'); } break; }
        if(moveTo(tr.position.x+0.9, tr.position.z+0.4, 1.3)){ ai.state='fuelChop'; ai.pause=3; } break; }
      case 'fuelChop': ai.pause-=dt; task='chop';
        if(ai.pause<=0){ var t2=ai.tree; if(t2 && t2.userData && !t2.userData.stump && t2.userData.wood>0){ t2.userData.wood--; S.wood=(S.wood||0)+1; t2.scale.multiplyScalar(0.85);
            if(t2.userData.wood<=0){ t2.userData.stump=true; t2.userData.regrowAt=Date.now()+180000; t2.scale.set(0.22,0.16,0.22); ai.tree=null; } }
          ai.pause=3; if((S.wood||0)>=Math.max(1,Math.floor((S.oil||0)/2)) || (S.wood||0)>=6){ S.hud.msg('🪓 Drill worker '+(wi+1)+' chopped wood for the fuel refinery'); persist(); ai.state='fuelToFurnace'; }
          else if(!ai.tree) ai.state='fuelToTree'; }
        break;
      case 'fuelToFurnace': { var fp=S.buildings&&S.buildings.furnace?S.buildings.furnace.position:{x:0,z:0}; if(moveTo(fp.x+0.6, fp.z+1.7, 1.3)){ ai.state='fuelRefine'; ai.pause=5; } break; }
      case 'fuelRefine': ai.pause-=dt; task='furnace';
        if(ai.pause<=0 && (S.wood||0)<1){ ai.state='fuelToTree'; break; }
        if(ai.pause<=0){ var made=0; while((S.oil||0)>=2 && (S.wood||0)>=1 && made<12){ S.oil-=2; S.wood-=1; S.fuel=(S.fuel||0)+3; made+=3; }
          S._fuelRunner=null; if(made) S.hud.msg('⛽ Drill worker '+(wi+1)+' refined '+made+' fuel at the furnace — the drills are running again'); persist(); try{ S.hud.refresh(); }catch(_){}
          ai.state=(S.fuel||0)>0.01?'toDrill':'waitFuel'; }
        break;
      case 'waitEnergy':
        if(_leverOf(DI)===wi) _setLever(DI,null);
        ai.state='toDrill';   // wages now come out of the haul, so a low balance never stops the drill
        break;
    }
    g.position.y=terrainHeightAt(g.position.x,g.position.z);
    _animateRig(g.userData&&g.userData.rig, task, now, dt, moving, W);
    var badge=_ensureWorkerBadge(W);
    if(badge){ badge.visible=true;
      var st=(ai.state==='waitFuel'?'🛢️ ':ai.state==='waitEnergy'?'⚡ ':ai.state==='queue'?'⏳ ':'');
      setLiveLabel(badge, st+'🏦⚡'+Math.round(L.earned||0)+' · 🎒'+(ai.carry||0)+'/'+DRILL_CARRY_CAP); }
  }
  function _workerAiTick(W,wi,dt,now){
    var L=_workerLedger(wi), g=W.g;
    if(!W.ai) W.ai={state:'toPit',swings:0,carry:0,carryVal:0,pause:0,digCell:null};
    var ai=W.ai, moving=false;
    function moveTo(tx,tz,speed){ var dx=tx-g.position.x,dz=tz-g.position.z,d=Math.hypot(dx,dz);
      if(d>0.18){ var s=Math.min(d,dt*(speed||1.2)*(1+jfx('speed'))); g.position.x+=dx/d*s; g.position.z+=dz/d*s; g.rotation.y=Math.atan2(dx,dz); moving=true; return false; } return true; }
    var task='idle';
    switch(ai.state){
      case 'toPit':
        if((S.reserve||0)<=0){ ai.state='idleOut'; break; }
        if(L.energy<=(WORKER_ENERGY_PER_DIG/(1+jfx('energy')))){ ai.state='toRest'; break; }
        if(!ai.digCell){ var a=Math.random()*Math.PI*2, r=0.6+Math.random()*((S.gridInfo?S.gridInfo.half:5.6)*0.62);
          ai.digCell={x:Math.cos(a)*r, z:Math.sin(a)*r}; }
        if(moveTo(ai.digCell.x,ai.digCell.z,1.2)){ ai.state='dig'; ai.swings=0; ai.pause=0; }
        break;
      case 'dig':
        task='shovel';
        W.digClock=(W.digClock||0)+dt/1.45;                 // one scoop every ~1.45 s
        W.actionPulse=Math.max(W.actionPulse||0,0.6);
        var _cy=Math.floor(W.digClock), _cu=W.digClock-_cy;
        if(_cu>0.64 && W._tossed!==_cy){ W._tossed=_cy;      // sand leaves the blade at the top of the toss
          var th2=g.rotation.y+1.3; spawnDust(g.position.x+Math.sin(th2)*1.1, terrainHeightAt(g.position.x,g.position.z)+0.6, g.position.z+Math.cos(th2)*1.1); }
        ai.pause-=dt;
        if(ai.pause<=0){
          ai.pause=1.45; ai.swings++;
          if(ai.swings>=WORKER_SWINGS_PER_DIG){
            // A REAL dig — same effects, same mineral table, same finite reserve as the player.
            if((S.reserve||0)>0){
              deformPit(g.position.x,g.position.z,0.5,1.5);
              spawnRubble(g.position.x, terrainHeightAt(g.position.x,g.position.z)+0.1, g.position.z);
              var rnd=mulberry32(hashSeed(S.profile.plotId+'|w'+wi+'|'+Math.floor(now/700)));
              var m=rollDig(S.profile, 1+rnd()*3, rnd);
              S.reserve=Math.max(0,(S.reserve||0)-1);
              if(m&&m.id!=='gravel'){ ai.carry++; ai.carryVal+=(CATALOG[m.id]?CATALOG[m.id].value:1); _workerOreFx(m,g.position.x,g.position.z); ai.foundOre=true; }
              if((S.reserve||0)===0){ persist(); celebrateMineComplete('SAND PIT COMPLETE!','⛏️ Your workers hit the bottom of the pit — the surface is exhausted.','⛰️ The ROCK MINE is now unlocked! Head to the Mine Entrance and remove the planks.'); }
            }
            L.energy=Math.max(0,L.energy-(WORKER_ENERGY_PER_DIG/(1+jfx('energy'))));
            ai.digCell=null;
            if(ai.carry>=(WORKER_CARRY_CAP+Math.round(jfx('carry')))) ai.state='toBank';
            else if(L.energy<=(WORKER_ENERGY_PER_DIG/(1+jfx('energy')))) ai.state=(ai.carry>0)?'toBank':'toRest';
            else ai.state='toPit';
            if(ai.foundOre){ ai.foundOre=false; ai.after=ai.state; ai.state='pickup'; W.pickT=0; }   // bend down and gather the find first
          }
        }
        break;
      case 'pickup':
        task='pickup'; W.pickT=(W.pickT||0)+dt/1.6;
        if(W.pickT>=1){ W.pickT=0; ai.state=ai.after||'toPit'; }
        break;
      case 'toBank': { if(_bankWalk(W,wi,moveTo,1.35)){ ai.state='deposit'; ai.pause=1.2; } break; }
      case 'deposit':
        ai.pause-=dt;
        if(ai.pause<=0){
          // Wages come out of the haul itself, so a worker can never cost more than he brings in.
          var v=Math.round(ai.carryVal*marketMult());
          var wage=v>0?Math.max(1,Math.ceil(v*(WORKER_WAGE_RATE*(1+jfx('wage'))))):0, net=Math.max(0,v-wage);
          L.wagePaid+=wage;
          _creditLive(net,'worker');          // lands in your balance now (whole coins; fractions carry over)
          L.earned+=net; L.deposits++;
          S.hud.msg('🏦 Worker '+(wi+1)+' banked ore worth ⚡'+v+' — kept ⚡'+wage+' wage, ⚡'+net+' to you');
          ai.carry=0; ai.carryVal=0; persist(); S.hud.refresh();
          ai.state=(L.energy<=(WORKER_ENERGY_PER_DIG/(1+jfx('energy'))))?'toRest':((S.reserve||0)>0?'toPit':'idleOut');
        }
        break;
      case 'toRest': {
        if(S.houses>0){ var rp=_bunkhousePos(), hk=wi%Math.max(1,S.houses), bx=rp.x-hk*4.6+((wi>>1)%3-1)*0.7;
          // round the east end of the rails (never through the train or the bank), then to his own bunkhouse's door
          if(_trackLocal(g.position.x,g.position.z).lz>-0.6){ var w1=ai._rx?_trackWorld(13,-2.6):_trackWorld(13,2.6), wb1=_aroundBank(g.position.x,g.position.z,w1.x,w1.z);
            if(wb1){ moveTo(wb1.x,wb1.z,1.2); break; } if(moveTo(w1.x,w1.z,1.2)) ai._rx=ai._rx?0:1; break; }
          if(moveTo(bx,rp.z+2.2,1.2)){ ai.state='rest'; ai._rx=0; } break; }
        var fs=_campfireSeat(wi); if(moveTo(fs.x,fs.z,1.2)){ ai.state='restFire'; g.rotation.y=fs.face; } break; }
      case 'restOpen': ai.state='toRest'; break;   // older saves rested where they stood — send them to the fire
      case 'rest': case 'restFire':
        // Bunkhouse bed restores fastest; the campfire a little slower — just like the player.
        if(ai.state==='restFire'){ task='restSit'; var fs2=_campfireSeat(wi); g.rotation.y=fs2.face; }
        L.energy=Math.min(WORKER_ENERGY_MAX, L.energy + dt*(WORKER_ENERGY_MAX/(WORKER_REST_SECS*(1+jfx('rest'))))*(ai.state==='rest'?1:0.75));
        if(L.energy>=WORKER_ENERGY_MAX-0.5){ L.energy=WORKER_ENERGY_MAX; ai.state=(S.reserve||0)>0?'toPit':'idleOut'; }
        break;
      case 'unpaid': ai.state='toPit'; break;   // legacy state from older saves
      case 'idleOut':
        if((S.reserve||0)>0){ ai.state='toPit'; break; }
        // sand pit exhausted → rock mine → crystal mine (members) → help build/run another drill (Ryan 2026-10-13)
        if(!rockOpen() && (S.wood||0)>=10){ S.wood-=10; S.unlockedRock=true; try{ _refreshPortals(); }catch(_){} persist(); S.hud.msg('🪵 Your crew pried the planks off the rock mine entrance (−10 wood) and went to work down there'); }
        if(rockOpen() && (S.rockReserve==null || S.rockReserve>0)){ ai.seam='rock'; ai.state='toRock'; break; }
        if(isMemberInMine() && (S.gemReserve||0)>0 && !((S.rockReserve||0)>0)){ ai.seam='crystal'; ai.state='toRock'; break; }   // crystal mine opens once the rock seam is spent
        // nowhere left to dig: he keeps his miner job (your choice) and lends a hand at the drills until new ground opens
        break;
      case 'toRock': {
        // (Ryan 2026-10-16) crystal seam → walk into the CRYSTAL cavern entrance (they used to walk into the rock mine)
        if(ai.seam!=='crystal' && S.rockReserve!=null && S.rockReserve<=0){ ai.state='idleOut'; break; }
        var pg=S.buildings&&(ai.seam==='crystal'?(S.buildings.gemportal||S.buildings.portal):S.buildings.portal); if(!pg){ ai.state='idleOut'; break; }
        if(L.energy<=(WORKER_ENERGY_PER_DIG/(1+jfx('energy')))){ ai.state='toRest'; break; }
        var pd=_bLocal(pg,0,0.9); if(moveTo(pd.x,pd.z,1.25)){ ai.state='inRock'; ai.rockT=0; g.visible=false; S.hud.msg((ai.seam==='crystal'?'💎 Worker '+(wi+1)+' headed down into the crystal mine':'⛰️ Worker '+(wi+1)+' headed down into the rock mine')); }
        break; }
      case 'inRock':
        // working the rock seam out of sight: one haul every ~35 s, rarer ore than the sand pit
        ai.rockT=(ai.rockT||0)+dt;
        if(ai.rockT>=60){ ai.rockT=0;
          if(ai.seam!=='crystal' && S.rockReserve!=null && S.rockReserve<=0){ ai.state='leaveRock'; break; }
          var rr=mulberry32(hashSeed(S.profile.plotId+'|rk'+wi+'|'+Math.floor(now/1000)));
          var m2;
          if(ai.seam==='crystal'){ if((S.gemReserve||0)<=0){ ai.state='leaveRock'; break; } var gp2=GEM_MINE_RAW_IDS.filter(function(id){ return CATALOG[id]; }); m2=CATALOG[gp2[Math.floor(rr()*gp2.length)]]; S.gemReserve=Math.max(0,S.gemReserve-1); }
          else { m2=rollDig(S.profile, 6+rr()*7, rr); if(S.rockReserve!=null) S.rockReserve=Math.max(0,S.rockReserve-1); }
          if(m2&&m2.id!=='gravel'){ ai.carry++; ai.carryVal+=(CATALOG[m2.id]?CATALOG[m2.id].value:1)*1.25; }   // deeper seams pay a little more
          L.energy=Math.max(0,L.energy-(WORKER_ENERGY_PER_DIG/(1+jfx('energy'))));
          if(ai.carry>=(WORKER_CARRY_CAP+Math.round(jfx('carry'))) || L.energy<=(WORKER_ENERGY_PER_DIG/(1+jfx('energy')))){ ai.state='leaveRock'; }
        }
        break;
      case 'leaveRock': {
        g.visible=true; var pe=S.buildings&&(ai.seam==='crystal'?(S.buildings.gemportal||S.buildings.portal):S.buildings.portal); if(pe){ var po=_bLocal(pe,0,1.6); g.position.x=po.x; g.position.z=po.z; }
        ai.state=ai.carry>0?'toBank':(L.energy<=(WORKER_ENERGY_PER_DIG/(1+jfx('energy')))?'toRest':'idleOut');
        break; }
    }
    g.position.y=terrainHeightAt(g.position.x,g.position.z);
    if(moving && (ai.state==='toPit'||ai.state==='toBank')) task='carryShovel';
    _animateRig(g.userData&&g.userData.rig, task, now, dt, moving, W);
    // Floating ledger above the head: lifetime deposits, energy, satchel
    var badge=_ensureWorkerBadge(W);
    if(badge){ badge.visible=true;
      setLiveLabel(badge, _workerTicker(W,wi,now)); }
    // live-refresh the status panel if the player is inspecting this worker
    if(S._workerPanel===wi && S.el.panel.style.display!=='none' && Math.floor(now/1000)!==W._panelTick){ W._panelTick=Math.floor(now/1000); openWorkerPanel(wi); }
    // green energy sparks drift into a worker resting by the fire
    if(K() && K().energySparks){ if(!W.sparks){ var h3=(S.gridInfo&&S.gridInfo.half)||5.6; W.sparks=K().energySparks(S.scene,-2.6,0.55,h3+3.2,{count:22,size:0.16}); }
      W.sparks.update(dt, ai.state==='restFire', {x:g.position.x, y:1.2, z:g.position.z}, now); }
  }
  function hireWorker(){ if(S.workers>=CREW.MAX_WORKERS){ S.hud.msg('👷 A camp can hold up to '+CREW.MAX_WORKERS+' workers — this crew is full.'); return; }
    if(S.workers>=workerCap()){ S.hud.msg('🏠 No room — build a bunkhouse at the Train Conductor (workers sleep somewhere!)'); return; }
    var nH=S.workers+1, cost=hireCost(nH), tms=hireTrainMs(nH); if(playerEnergy()<cost){S.hud.msg('Need ⚡'+cost+' Energy to hire');return;} if(S.trainJob){ S.hud.msg('🚂 The train is already out — back in '+_fmtDur(S.trainJob.returnAt-Date.now())); return; }
    _localEnergy-=cost; _tmBk('Worker hired', -cost); S.trainJob={ returnAt: Date.now()+tms, total:tms };
    S.hud.refresh(); persist(); S.hud.msg('🚂 The train steams off to fetch worker #'+nH+' — back in about '+_fmtDur(tms)+'!'); openBuilding('train'); }
  function assignWorkerJob(job,delta){
    if(!S.workerJobs[job]&&S.workerJobs[job]!==0) return;
    if(delta>0){
      if(job==='jeweler' && (S.workerJobs.jeweler||0)>=JEWELER_SEATS){ S.hud.msg('💍 3 jewelers max — 2 at the jewelry table and 1 at the cutting wheel. They swap places as each piece moves to its next step.'); return; }
      if(unassignedWorkers()<=0){ S.hud.msg('No unassigned workers available'); return; }
      S.workerJobs[job]+=1;
    } else {
      if((S.workerJobs[job]||0)<=0){ S.hud.msg('No '+job+' workers to unassign'); return; }
      S.workerJobs[job]-=1;
    }
    S.manualJobs=true; S._roleSig=null;   // the player manages jobs now — the crew planner stops placing free workers
    rebalanceWorkerJobs(); persist(); S.hud.refresh(); openBuilding('train');
  }
  function trainSkill(job){
    var assigned=S.workerJobs[job]||0;
    if(!assigned){ S.hud.msg('Assign at least one '+(job==='jeweler'?'jeweler':'miner')+' first'); return; }
    var tier=S.workerSkill[job]||1, cost=EP(Math.round((job==='jeweler'?CREW.JEWELER_COST:CREW.MINER_COST)*Math.pow(tier,1.5)));
    if(tier>=CREW.MAX_SKILL){ S.hud.msg((job==='jeweler'?'Jeweler':'Miner')+' skill is maxed (level '+CREW.MAX_SKILL+').'); openBuilding('train'); return; }
    if(playerEnergy()<cost){ S.hud.msg('Need ⚡'+cost+' to train '+job+' skill'); return; }
    _localEnergy-=cost; _tmBk('Worker training', -cost); S.workerSkill[job]=tier+1; persist(); S.hud.refresh();
    S.hud.msg('📈 '+(job==='jeweler'?'Jeweler':'Miner')+' skill now level '+S.workerSkill[job]+' — '+(job==='jeweler'?'×'+jewelerSkillMult().toFixed(2)+' jeweler output & crafting speed':'×'+minerSkillMult().toFixed(2)+' miner output')); openBuilding('train');
  }
  function buyOilRig(){ if(S.oilRig>=3){S.hud.msg('Oil rig fully upgraded');return;} var cost=EP(400*(S.oilRig+1)); if(playerEnergy()<cost){S.hud.msg('Need ⚡'+cost+' Energy');return;} _localEnergy-=cost; _tmBk('Oil rig', -cost); S.oilRig++; S.hud.refresh(); persist(); S.hud.msg('🛢️ Oil rig tier '+S.oilRig+' — passive Energy while away'); openBuilding('oilrig'); }
  function buyHelipad(){
    var HELIPAD_COST=EP(250);
    if(S.helipadOwned){ S.hud.msg('🚁 Helipad already active — manage drones here!'); openBuilding('helipad'); return; }
    if(playerEnergy()<HELIPAD_COST){ S.hud.msg('Need ⚡'+HELIPAD_COST+' to unlock the Helipad'); return; }
    _localEnergy-=HELIPAD_COST; _tmBk('Helipad', -HELIPAD_COST);
    S.helipadOwned=true;
    persist(); S.hud.refresh();
    // Un-ghost the pad and update its label
    if(S._helipadPadGroup) setGhost(S._helipadPadGroup,false);
    if(S._helipadLabel && S._helipadLabel.userData && S._helipadLabel.userData._setText)
      S._helipadLabel.userData._setText('🚁 HELIPAD');
    // Launch the survey rover
    if(S.scene && S.gridInfo) _buildHybridDroneMesh(S.scene, S.gridInfo.half);
    S.hud.msg('🚁 Helipad unlocked! The tank-tread rover drone is launching from the pad. Walk to the 🚁 HELIPAD to deploy your mine fleet.');
    openBuilding('helipad');
  }

  /* Building panel */
  function _spendBars(n){ if(S.barsCount<n) return false; var left=n; Object.keys(S.bars).forEach(function(k){ if(left<=0)return; var take=Math.min(left,S.bars[k]); S.bars[k]-=take; left-=take; if(!S.bars[k])delete S.bars[k]; }); S.barsCount=countMap(S.bars); return true; }
  function buildDrill(){ var need=10*(S.drill+1); if(!_spendBars(need)){ S.hud.msg('Need '+need+' 🧱 bars — smelt more ore at the furnace'); return; } S.drill++; if(S.drillCount<1){ S.drillCount=1; } if(S.drillMeshBuilt)setGhost(S.drillMeshBuilt,false); S.hud.refresh(); persist(); S.hud.msg('🛠️ Drill tier '+S.drill+' running!'); openBuilding('drill'); }
  function buyExtraDrill(){ var MAX_DRILLS=DRILL_MAX; if((S.drillCount||0)>=MAX_DRILLS){S.hud.msg('Maximum '+DRILL_MAX+' drills reached!');return;} if(!S.drill){S.hud.msg('Build your first drill first.');return;} var cost=20; if(!_spendBars(cost)){S.hud.msg('Need '+cost+' 🧱 bars to add another drill');return;} S.drillCount=(S.drillCount||1)+1; _addExtraDrillMesh(S.drillCount-1); S.hud.refresh(); persist(); S.hud.msg('🛠️ Drill #'+S.drillCount+' added — idle ore production increased!'); openBuilding('drill'); }
  function buyLantern(){ var c=EP(80); if(playerEnergy()<c){S.hud.msg('Need ⚡'+c);return;} _localEnergy-=c; _tmBk('Lantern', -c); S.lantern=true; S.oil+=2; persist(); S.hud.msg('🕯️ Lantern bought (+2 oil) — it lights itself in the deep'); openBuilding('store'); }
  function buyOil(){ var c=EP(25); if(playerEnergy()<c){S.hud.msg('Need ⚡'+c);return;} _localEnergy-=c; _tmBk('Lamp oil', -c); S.oil+=5; persist(); S.hud.msg('🛢️ +5 lamp oil'); openBuilding('store'); }
  /* CANONICAL ROCK/CRYSTAL ENVIRONMENT (GAME_LOOP_SPEC §7.1, corrected 2026-07-07):
   * cave-experience.html IS the enhanced rock/crystal mine — immersive tunnels,
   * FBM cave walls, the maze. The in-engine rock tier is the legacy fallback only.
   * State bridges via localStorage:
   *   cfgCaveEntry  — written here (plot context for cave-mine-gameplay.js)
   *   cfgCaveReturn — written by cave-mine-gameplay.js on exit; read by game.js */
  function _enterCaveExperience(mineType){
    persist(); // flush current mine state first
    try{ _savePending(); }catch(_){}   // the cave reads (and adds to) the camp's unsettled Energy tab
    var plot=S.plot;
    var uid=(plot&&plot.player&&plot.player.userId)||'guest';
    var returnUrl=window.location.href;
    try{ localStorage.setItem('cfgCaveEntry', JSON.stringify({
      plotId:     plot.plotId||'demo',
      userId:     uid,
      mineType:   mineType,
      region:     (window.tmPlotRegion?window.tmPlotRegion(plot):plot.region)||'frontier',
      mineralScore: plot.mineralScore||50,
      // Pass reserves so the cave enforces the same finite-maze progression
      rockReserve: S.rockReserve, gemReserve: S.gemReserve,
      // (Ryan 2026-10-15) names & prices of everything in the backpack, so the cave buyer shows and buys all of it
      catalog: (function(){ var c={}; Object.keys(S.inventory||{}).forEach(function(id){ var m=CATALOG[id]; if(m) c[id]={name:m.name, emoji:m.emoji||'🪨', value:m.value||1}; }); return c; })(),
      tm:         (function(){ try{ return Math.round(playerEnergy()*100)/100; }catch(_){ return null; } })(),   // balance incl. unsettled camp Energy (older caves)
      serverTm:   (function(){ try{ var lp=_livePlayer(); return lp&&isFinite(lp.arayaEnergyBalance)?Number(lp.arayaEnergyBalance):null; }catch(_){ return null; } })(),   // server balance; the cave adds the camp's pending tab itself
      gold:       (function(){ try{ return playerGold(); }catch(_){ return null; } })(),
      returnUrl:  returnUrl
    })); }catch(e){}
    // Loading veil first so the 2D map never flashes while the cave page loads
    try{ var hv=document.documentElement; hv.setAttribute('data-veil', mineType==='crystal'?'\uD83D\uDC8E  Loading crystal cavern\u2026':'\u26CF\uFE0F  Loading mine\u2026'); hv.classList.add('tm-boot-veil'); }catch(e){}
    try{ exit(); }catch(e){}
    var base=window.location.href.replace(/\/[^/]*$/, '/');
    window.location.href=base+'cave-experience.html?mineType='+encodeURIComponent(mineType)+'&plotId='+encodeURIComponent(plot.plotId||'')+'&returnUrl='+encodeURIComponent(returnUrl);
  }
  function switchMine(){
    if(S.mineType==='sand'){
      // PROGRESSION GATE (spec §2): the rock mine opens by EXHAUSTION, not depth —
      // the sand reserve must be fully mined out before the mountain unseals.
      // Developer bypass: creator can always enter without mining out the reserve.
      if(!isDevUser() && (S.reserve||0)>0){ S.hud.msg('⛏️ The sand pit still holds '+S.reserve+' minerals — mine it out to unlock the rock mine.'); return; }
      if(!S.unlockedRock){ S.unlockedRock=true; _refreshPortals(); } // auto-unlock for dev or if already open
      // NOTE: the engine save stays mineType='sand' — every plot entry starts at the
      // surface camp; rock/crystal live in cave-experience.html behind this gate.
      S.hud.msg('⛰️ Entering the rock mine tunnel…');
      setTimeout(function(){ _enterCaveExperience('rock'); }, 400);
    } else {
      // In rock mine — exit back to surface camp
      var plot=S.plot; S.mineType='sand'; persist(); closePanel();
      S.hud.msg('🏕️ Returning to the surface camp…');
      setTimeout(function(){ try{ exit(); }catch(e){} setTimeout(function(){ global.CFGMine3D.enter(plot); },80); },600);
    }
  }
  function enterGemMine(){
    // Developer bypass: creator can always enter the gem mine.
    var dev=isDevUser();
    // PROGRESSION GATE (spec §2): crystal unseals only when the rock mine is exhausted…
    // …AND the player is a member (memberships fund the vault — spec §6).
    if(!dev && !isMemberInMine()){ S.hud.msg('💎 Gem Mine requires an active membership or ARAYA Energy (⚡) holdings. Connect your wallet in the Profile tab.'); return; }
    // Engine save stays 'sand' — surface camp is always the hub (see switchMine note).
    closePanel(); S.hud.msg('💎 Entering the Crystal Cavern — Gem Mine…');
    setTimeout(function(){ _enterCaveExperience('crystal'); }, 400);
  }
  function exitGemMine(){
    // Crystal cavern exit handled by cave-mine-gameplay.js — this function kept for legacy safety
    var plot=S.plot; S.mineType='rock';
    persist(); closePanel(); S.hud.msg('🚶 Leaving the Crystal Cavern — returning to the rock mine…');
    setTimeout(function(){ try{ exit(); }catch(e){} setTimeout(function(){ global.CFGMine3D.enter(plot); },80); },600);
  }
  function unlockRockMine(){
    // PROGRESSION GATE (spec §2): planks can only come off once the sand pit is exhausted.
    // Developer bypass: creator can always unlock without mining out the reserve.
    if(!isDevUser() && (S.reserve||0)>0){ S.hud.msg('⛏️ The rock mine opens only when the sand pit is mined out — '+S.reserve+' minerals left up top.'); return; }
    var woodCost=10;
    if(!isDevUser() && S.wood<woodCost){ S.hud.msg('Need '+woodCost+' 🪵 wood to remove the entrance planks (have '+S.wood+')'); return; }
    if(!isDevUser()) S.wood-=woodCost; S.unlockedRock=true;
    _refreshPortals();
    addXp(5); persist(); S.hud.refresh();
    S.hud.msg('⛏️ Planks removed! The rock mine entrance is now fully open.'); openBuilding('portal'); }
  function levelMult(){ return 1 + Math.min(0.5, (S.level-1)*0.02); }
  /** Which horizon the automated drill is boring through right now. */
  function _drillStage(){
    if((S.reserve||0)>0) return 'sand';
    if((S.rockReserve||0)>0 || !isMemberInMine()) return 'rock';
    return 'crystal';
  }
  function addXp(n){ S.xp+=n; var lvl=Math.floor(Math.sqrt(S.xp/50))+1;
    if(lvl>S.level){ S.level=lvl; S.hud.msg('🌟 LEVEL '+lvl+'! Sale payouts now ×'+levelMult().toFixed(2)); }
    persist(); }
  function _mineHealth(){ var parts=[],c=S.cond||{};
    if(S.drill)parts.push(c.drill||100); if(S.oilRig)parts.push(c.rig||100); if(S.sluice)parts.push(c.sluice||100);
    if(!parts.length) return 100; return Math.round(parts.reduce(function(a,b){return a+b;},0)/parts.length); }
  function repairMachine(m){ if(S.barsCount<1||S.wood<5){ S.hud.msg('Repair needs 1 🧱 bar + 5 🪵 wood'); return; }
    _spendBars(1); S.wood-=5; S.cond[m]=100; persist(); S.hud.refresh(); S.hud.msg('🔧 Repaired — running at full output');
    try{ if(S._panelKind && S.el.panel && S.el.panel.style.display!=='none') openBuilding(S._panelKind); }catch(_){} }   // (2026-10-20) the panel shows 100% straight away (oil rig, sluice, drill)
  function buildSluice(){ if(S.sluice){return;} if(!S.wellDug){ S.hud.msg('⛏️ Dig the well first — the sluice pumps well water'); return; } if(S.barsCount<6||S.wood<20){ S.hud.msg('Sluice needs 6 🧱 bars + 20 🪵 wood'); return; }
    _spendBars(6); S.wood-=20; S.sluice=true; if(S.sluiceBuilt)setGhost(S.sluiceBuilt,false); persist(); S.hud.refresh();
    S.hud.msg('🧺 Sluice built! Refine fuel at the furnace (2 oil + 1 wood → 3 fuel) to run it.'); openBuilding('sluice'); }
  function refineFuel(){ if(S.oil<2||S.wood<1){ S.hud.msg('Refining needs 2 🛢️ oil + 1 🪵 wood'); return; }
    S.oil-=2; S.wood-=1; S.fuel+=3; addXp(4); persist(); S.hud.refresh(); S.hud.msg('⛽ +3 fuel refined'); openBuilding('furnace'); }
  function buildFacet(){ if(S.facet)return; if(S.barsCount<8){ S.hud.msg('Faceting machine needs 8 🧱 bars'); return; }
    _spendBars(8); S.facet=true; if(S.facetBuilt)setGhost(S.facetBuilt,false); persist(); S.hud.refresh();
    S.hud.msg('💠 Faceting machine built — turn rough gems into cut gems!'); openBuilding('facet'); }
  // Real faceting sequence — the same steps a lapidary follows on the bench.
  var FACET_STEPS=['Dop the rough (attach to dop stick)','Preform the pavilion on the coarse lap','Cut pavilion facets to the index','Polish the pavilion','Transfer — re-dop crown side','Cut crown facets + table','Final polish & inspect'];
  // Merlin's GEM BOT cut designs (from the real machine's catalog)
  var GEMBOT_SHAPES=['Antique Cushion','Barrel','Calfs Head','Coffin','Cushion Triangle','Cut Corner Triangle','Decagon','Dodecagon','Emerald','Epaulette','Fan','Heart','Heptagon','Hexagon','Keystone','Kite','Long Hexagon','Long Octagon','Lozenge','Navette','Nonagon','Octagon','Old Mine','Oval','Pear','Pentagon','Rectangle','Rhomboid','Round','Shield','Square','Square Emerald','Star','Tapered Pentagon','Trapeze','Triangle','Undecagon'];
  // Every rough gem that can be faceted: crystal-cavern gems first (most valuable), then rock-mine roughs.
  var CUTTABLE_IDS = GEM_MINE_RAW_IDS.concat(ROUGH_GEM_IDS);
  function _firstRough(){ for(var i=0;i<CUTTABLE_IDS.length;i++) if((S.inventory[CUTTABLE_IDS[i]]||0)>0) return CUTTABLE_IDS[i]; return null; }
  function _finishCut(id){ if(S.inventory[id]>0){ S.inventory[id]--; if(!S.inventory[id])delete S.inventory[id]; }
    S.inventory['cut_'+id]=(S.inventory['cut_'+id]||0)+1;
    var shape=GEMBOT_SHAPES[Math.floor(Math.random()*GEMBOT_SHAPES.length)];
    S.hud.msg('💠 '+(CATALOG[id]?CATALOG[id].name:id)+' cut — '+shape+' design! Worth 2.5×'); }
  /** What the jewelers have to work with — backpack + bank vault. */
  function _jewelerSupply(){
    var inv=S.inventory||{}, v=S.vault||{}, cut=0, rough=0;
    Object.keys(inv).forEach(function(k){ if(k.indexOf('cut_')===0) cut+=inv[k]; });
    Object.keys(v).forEach(function(k){ if(k.indexOf('cut_')===0) cut+=v[k]; });
    CUTTABLE_IDS.forEach(function(id){ rough+=(inv[id]||0)+(v[id]||0); });
    var bars=(S.barsCount||0)+Object.keys(v).filter(function(k){ return k.indexOf('bar_')===0; }).reduce(function(t,k){ return t+v[k]; },0);
    return { cut:cut, rough:rough, bars:bars };
  }
  function _takeFrom(id){ if((S.inventory[id]||0)>0){ S.inventory[id]--; if(!S.inventory[id]) delete S.inventory[id]; S.invCount=Math.max(0,(S.invCount||0)-1); return true; }
    if(S.vault && (S.vault[id]||0)>0){ S.vault[id]--; if(!S.vault[id]) delete S.vault[id]; return true; } return false; }
  function _takeBar(){ if(_spendBars(1)) return true; var v=S.vault||{}, k=Object.keys(v).find(function(x){ return x.indexOf('bar_')===0 && v[x]>0; }); if(!k) return false; v[k]--; if(!v[k]) delete v[k]; return true; }
  /** Jeweler workers actually produce: one job every ~45 s each (faster with jeweler skill). Finished pieces go to the bank vault. */
  /* ── Crew planner (runs every few seconds): nobody stands idle at the fire unless resting.
     • at most 3 jewelers have a bench (1 cutter + 2 setters); extra jewelers crew the drills
     • 2 workers per drill; workers with no job go to the open mines, or to the drills once the mines are worked out
     • drills are full and more hands are waiting → the crew builds another drill from the camp's bars (up to 20)
     40 workers ⇒ 20 drills × 2. Non-members' crews go to the drills when the rock mine runs out; members also
     keep their jewelers and crystal-cavern crews working. */
  var DRILL_MAX=20, DRILL_SEATS=2, JEWELER_SEATS=3, EXTRA_DRILL_BARS=20;
  function _drillSeats(){ return S.drill>0 ? DRILL_SEATS*Math.max(1,S.drillCount||1) : 0; }
  /* (Ryan 2026-10-15) Per-drill crews. S.drillCrew[d] = how many of your drill hands work drill d (0–2). The total always
     equals the Drill-crew job count; you can move hands between drills at the drill or in the Train Conductor. */
  function _drillTotal(){ return S.drill>0 ? Math.max(1,S.drillCount||1) : 1; }
  function _normDrillCrew(){
    var n=_drillTotal(), want=Math.max(0,(S.workerJobs&&S.workerJobs.drill)||0), C=Array.isArray(S.drillCrew)?S.drillCrew.slice(0,n):[], i, sum=0;
    while(C.length<n) C.push(0);
    for(i=0;i<n;i++){ C[i]=Math.max(0,Math.min(DRILL_SEATS,Math.floor(+C[i]||0))); sum+=C[i]; }
    for(i=n-1;i>=0&&sum>want;i--) while(C[i]>0&&sum>want){ C[i]--; sum--; }
    for(i=0;i<n&&sum<want;i++) while(C[i]<DRILL_SEATS&&sum<want){ C[i]++; sum++; }
    S.drillCrew=C; return C;
  }
  function _drillPos(d){ var h=S.gridInfo?S.gridInfo.half:5.6, b0=S.buildings&&S.buildings.drill;
    if(!d) return b0?b0.position:{x:h+5,z:-(h+4)};
    var x=S._extraDrills&&S._extraDrills[d]; return x?x.position:_extraDrillPos(d,h); }
  function _drillAnchor(d){ var a0=_stationAnchor('drill'); if(!d) return a0; var p0=_drillPos(0), pd=_drillPos(d); return {x:a0.x+pd.x-p0.x, z:a0.z+pd.z-p0.z, face:a0.face}; }
  function _drillCycleOf(d){ S._drillCycles=S._drillCycles||[]; var c=S._drillCycles[d||0]; if(!c){ c=S._drillCycles[d||0]={phase:'home',timer:0,leverZ:-0.5,bitDepth:0,active:false,lastTickAt:0}; } if(!d) S._drillCycle=c; return c; }
  function _resetDrillCycle(d){ var c=_drillCycleOf(d); c.phase='home'; c.timer=0; c.active=false; c.leverZ=-0.5; c.bitDepth=0; }
  function _leverOf(d){ S._drillLevers=S._drillLevers||[]; var v=S._drillLevers[d||0]; return v==null?null:v; }
  function _setLever(d,wi){ S._drillLevers=S._drillLevers||[]; S._drillLevers[d||0]=wi; if(!d) S._drillLever=wi; }
  function _drillIdxOf(wi){ var m=S._drillMap; return (m && m[wi]!=null) ? m[wi] : 0; }
  /** Which worker stands at which drill: your assigned drill crew fills each drill's seats in order; extra hands (more
      than the seats, or miners who crew the drills once every mine is worked out) go to the drill with the fewest hands. */
  function _planDrillMap(hands){
    var C=_normDrillCrew(), n=C.length, map={}, load=[], left=C.slice(), extra=[], i, d;
    for(d=0;d<n;d++) load.push(0);
    hands.forEach(function(wi){ if(workerRoleByIndex(wi)!=='drill'){ extra.push(wi); return; }
      for(d=0;d<n;d++) if(left[d]>0){ left[d]--; map[wi]=d; load[d]++; return; }
      extra.push(wi); });
    extra.forEach(function(wi){ var best=0; for(d=1;d<n;d++) if(load[d]<load[best]) best=d; map[wi]=best; load[best]++; });
    S._drillMap=map; S._drillLoad=load; return map;
  }
  function _drillStatus(d){ var c=_drillCycleOf(d), crew=(S._drillLoad&&S._drillLoad[d])||0;
    if(!crew) return '💤 no crew';
    if((S.fuel||0)<=0.01) return '⛽ out of fuel';
    if((S.cond.drill||100)<=25) return '🔧 needs repair';
    return ({lower:'⬇️ lowering the bit',drilling:'⚙️ drilling',raise:'⬆️ raising the bit'})[c.phase]||'🧺 hauling ore to the bank'; }
  /** Put one more (or one less) drill hand on drill d. Takes an unassigned worker when there is one. */
  function assignDrillWorker(d,delta){
    var C=_normDrillCrew(); if(d<0||d>=C.length) return;
    if(delta>0){
      if(C[d]>=DRILL_SEATS){ S.hud.msg('🛠️ Drill '+(d+1)+' already has '+DRILL_SEATS+' hands (its full crew)'); return; }
      if(unassignedWorkers()<=0){ S.hud.msg('No unassigned workers — take one off another job in the 🚂 Train Conductor first'); return; }
      S.workerJobs.drill=(S.workerJobs.drill||0)+1; C[d]++;
    } else {
      if(C[d]<=0){ S.hud.msg('Drill '+(d+1)+' has no crew to remove'); return; }
      S.workerJobs.drill=Math.max(0,(S.workerJobs.drill||0)-1); C[d]--;
    }
    S.drillCrew=C; S.manualJobs=true; S._roleSig=null; rebalanceWorkerJobs(); _normDrillCrew(); persist(); S.hud.refresh();
  }
  /** One row per drill (crew n/2, what it is doing, + / − buttons). Used by the drill panel and the Train Conductor. */
  /* (JetFuel 2026-10-16) One simple stepper for every crew count: the number sits between a red − and a green +,
     inside one box, so you see it change right where you tap. */
  /* (JetFuel 2026-10-16) Money in is green with a +, money out is red with a −, everywhere in the camp. */
  var C_IN='#4ade80', C_OUT='#f87171';
  function _mIn(t){ return '<b style="color:'+C_IN+'">+'+t+'</b>'; }
  function _mOut(t){ return '<b style="color:'+C_OUT+'">−'+t+'</b>'; }
  function _mNet(v,t){ return v>=0?_mIn(t):_mOut(t); }
  function _stepper(icon, label, count, max, sub, canMinus, canPlus, onMinus, onPlus){
    var r=document.createElement('div');
    r.style.cssText='display:flex;align-items:center;gap:10px;margin:6px 0;padding:8px 10px;border-radius:12px;background:#171b2a;border:1px solid rgba(255,255,255,.08);color:#e8ecf5;';
    r.innerHTML='<div style="font-size:22px;flex:0 0 auto">'+icon+'</div><div style="flex:1;min-width:0"><div style="font-weight:800;font-size:13.5px">'+label+'</div>'+(sub?'<div style="color:#99a;font-size:11px;line-height:1.3">'+sub+'</div>':'')+'</div>';
    var box=document.createElement('div'); box.style.cssText='display:flex;align-items:center;border:2px solid rgba(255,216,107,.45);border-radius:12px;overflow:hidden;flex:0 0 auto;background:#0e1018';
    var mk=function(txt,on,bg,fn){ var x=document.createElement('button'); x.textContent=txt; x.disabled=!on; x.setAttribute('aria-label',txt==='+'?'Add one':'Remove one');
      x.style.cssText='width:42px;height:40px;border:0;font:900 22px system-ui;cursor:'+(on?'pointer':'default')+';background:'+(on?bg:'#22252f')+';color:'+(on?'#fff':'#555');
      x.onclick=function(){ if(on) fn(); }; return x; };
    var num=document.createElement('div'); num.style.cssText='min-width:52px;text-align:center;font:900 18px system-ui;color:#ffd86b;padding:0 6px';
    num.innerHTML=count+(max!=null?'<span style="font-size:11px;color:#889;font-weight:700">/'+max+'</span>':'');
    box.appendChild(mk('−',canMinus,'#b3261e',onMinus)); box.appendChild(num); box.appendChild(mk('+',canPlus,'#1f8a46',onPlus));
    r.appendChild(box); return r;
  }
  function _drillCrewRows(box,reopen){
    var C=_normDrillCrew(), un=unassignedWorkers();
    C.forEach(function(c,d){
      var extra=Math.max(0,((S._drillLoad&&S._drillLoad[d])||0)-c);
      box.appendChild(_stepper('🛠️','Drill '+(d+1), c, DRILL_SEATS, _drillStatus(d)+(extra?' · +'+extra+' helping':''), c>0, c<DRILL_SEATS&&un>0,
        function(){ assignDrillWorker(d,-1); reopen(); }, function(){ assignDrillWorker(d,1); reopen(); }));
    });
  }
  function _minesOpen(){ return (S.reserve||0)>0 || !!(S.unlockedRock && (S.rockReserve||0)>0) || !!(isMemberInMine() && (S.gemReserve||0)>0 && !((S.rockReserve||0)>0)); }
  function _autoStaff(dt){
    S._staffT=(S._staffT||0)+dt; if(S._staffT<6) return; S._staffT=0;
    var n=S.workers||0; if(!n) return; var J=S.workerJobs||(S.workerJobs={}); rebalanceWorkerJobs();
    var before=JSON.stringify(J)+'|'+(S.drillCount||0);
    var open=_minesOpen(), free=n-assignedWorkers();
    var canOpenRock=!S.unlockedRock && !((S.reserve||0)>0) && (S.wood||0)>=10 && (S.rockReserve==null || S.rockReserve>0);
    if(S.manualJobs) free=0;   // (Ryan 2026-10-13) once you set jobs yourself, unassigned workers stay unassigned until you pick
    if(free>0){ if(open||canOpenRock) J.mine=(J.mine||0)+free; else J.drill=(J.drill||0)+free; }
    // (Ryan 2026-10-13) jobs the player chose are never moved — miners on worked-out ground crew the drills on their own
    // (Ryan 2026-10-16) when every mine is worked out the miners crew the drills too — the crew builds as many drills as
    // they need (2 hands per drill, up to 20), finding the bars themselves: see _crewBuildDrill
    var depl=_allMinesDepleted(), hands=(J.drill||0)+(depl?(J.mine||0):0), needD=Math.min(DRILL_MAX, Math.ceil(hands/DRILL_SEATS)), haveD=S.drill>0?Math.max(1,S.drillCount||1):0;
    if(hands>0 && haveD<needD) _crewBuildDrill(haveD===0?10:EXTRA_DRILL_BARS, haveD===0, needD);
    // still more drill hands than seats and the mines are open → they dig instead of waiting
    if(before!==JSON.stringify(J)+'|'+(S.drillCount||0)){ S._roleSig=null; try{ persist(); S.hud.refresh(); }catch(e){} }
  }
  /** Bars the crew can use right now: camp bars + bank-vault bars + bars cooling on the furnace table (they collect them). */
  function _barsAvail(){
    if(_furnaceOutCount()>0){ var o=S.furnaceOut||{}; Object.keys(o).forEach(function(k){ if(k==='__steel') S.steelBars=(S.steelBars||0)+o[k]; else S.bars[k]=(S.bars[k]||0)+o[k]; }); S.furnaceOut={}; S.barsCount=countMap(S.bars); _renderFurnaceTable(); }
    var v=S.vault||{}; return (S.barsCount||0)+Object.keys(v).filter(function(k){ return k.indexOf('bar_')===0; }).reduce(function(t,k){ return t+(v[k]||0); },0);
  }
  /** The crew fetches bars (or copper/iron ore to smelt) from your Market Vault into the bank vault. */
  function _campTake(kind,max,F){
    var api=global.cfgGame&&global.cfgGame._api, pl=S.plot&&S.plot.player; if(!api||!pl||!pl.userId) return;
    F.pending=true;
    api.post('/camps/take',{userId:pl.userId,plotId:S.profile.plotId,kind:kind,max:Math.ceil(max)}).then(function(r){ if(!S) return; F.pending=false;
      var t=(r&&r.taken)||{}, n=0; S.vault=S.vault||{};
      Object.keys(t).forEach(function(k){ var key=(kind==='bars' && k.indexOf('bar_')!==0)?'bar_'+k:k; S.vault[key]=(S.vault[key]||0)+t[k]; n+=t[k]; });
      if(n){ persist(); S.hud.msg('🚂 Your crew brought '+n+' '+(kind==='bars'?'bars':'ore')+' from your Market Vault into the bank vault to build drills'); }
      else F[kind==='bars'?'noMktBars':'noMktOre']=Date.now();
    }).catch(function(){ if(F) F.pending=false; });
  }
  /** (Ryan 2026-10-16) The crew builds a drill they need. Bars come from, in order: the camp's bars and bank vault →
   *  your Market Vault → copper/iron ore smelted at the furnace (ore from the bank vault, then the Market Vault) →
   *  and when there's nothing to smelt, they buy the parts with ARAYA Energy at 2× the price of the bars. */
  function _crewBuildDrill(cost, first, needD){
    var F=S._drillFund||(S._drillFund={}), now=Date.now(); if(F.pending) return;
    var avail=_barsAvail();
    function done(how){
      if(first){ S.drill=Math.max(1,S.drill||0); S.drillCount=Math.max(1,S.drillCount||0); if(S.drillMeshBuilt) setGhost(S.drillMeshBuilt,false); }
      else { S.drillCount=(S.drillCount||1)+1; _addExtraDrillMesh(S.drillCount-1); }
      S.barsCount=countMap(S.bars); F.stage=null; S._roleSig=null; persist(); try{ S.hud.refresh(); }catch(_){}
      S.hud.msg('🛠️ Your crew built drill #'+(first?1:S.drillCount)+' '+how+' — '+_drillSeats()+' drill seats for '+((S.workerJobs.drill||0)+(_allMinesDepleted()?(S.workerJobs.mine||0):0))+' hands');
    }
    if(avail>=cost){ for(var i=0;i<cost;i++) _takeBar(); done('from '+cost+' bars'); return; }
    // 2) bars waiting in the Market Vault
    if(!F.noMktBars || now-F.noMktBars>600000){ if(!F.askBars || now-F.askBars>60000){ F.askBars=now; _campTake('bars', cost-avail, F); return; } }
    // 3) a batch is already smelting → wait for it
    if(_anySmelting()){ if(F.stage!=='smelt'){ F.stage='smelt'; S.hud.msg('🔥 Your crew is smelting bars at the furnace for the next drill'); } return; }
    // 4) copper/iron ore in the bank vault or backpack → smelt it (1 wood per bar)
    var short=cost-avail, v=S.vault||{}, ore=BUILD_METAL_ORE_IDS.reduce(function(t,id){ return t+(v[id]||0)+(S.inventory[id]||0); },0);
    if(S.furnaces>0 && (S.wood||0)>0 && ore>0){
      var want=Math.min(short, S.wood||0);
      BUILD_METAL_ORE_IDS.forEach(function(id){ var m=Math.min(want, v[id]||0); if(m>0){ v[id]-=m; if(!v[id]) delete v[id]; S.inventory[id]=(S.inventory[id]||0)+m; S.invCount=(S.invCount||0)+m; want-=m; } });
      smeltAll(true); F.stage='smelt'; return; }
    // …ore from the Market Vault
    if(S.furnaces>0 && (S.wood||0)>0 && (!F.noMktOre || now-F.noMktOre>600000) && (!F.askOre || now-F.askOre>60000)){ F.askOre=now; _campTake('ore', short, F); return; }
    // 5) nothing to smelt: buy the drill parts with ARAYA Energy at 2× the bars' price
    var per=EP((CATALOG.copper?CATALOG.copper.value:15)*2)*2, price=Math.round(per*short*100)/100;
    if(playerEnergy()>=price){ for(var j=0;j<avail;j++) _takeBar(); _localEnergy-=price; _tmBk('Drill parts bought by the crew (2× bar price)', -price); done('— '+(avail?avail+' bars + ':'')+'⚡'+price+' of parts (2× bar price, no bars or ore to smelt)'); return; }
    if(!F.warnAt || now-F.warnAt>300000){ F.warnAt=now; S.hud.msg('🛠️ Your crew needs '+short+' more bars for drill #'+((S.drillCount||0)+1)+' — no bars or copper/iron ore in the bank or Market Vault, and ⚡'+price+' to buy the parts. Add bars, ore + wood, or Energy.'); }
  }
  function _jewelerProduce(dt){ /* replaced by the visible jeweler loop (_jewelerAiTick) — Ryan 2026-10-13 */ }
  /* ── Jewelers (Ryan 2026-10-13): a visible crafting loop, max 3 at the benches.
     bank (fetch gold/silver ore) → sluice (wash) → furnace (smelt GOLD/SILVER bars only — copper & iron are for building)
     → faceting machine (cut a rough stone if there's no cut gem) → jewelry bench (set the gem) → bank (deposit the piece).
     Finished jewelry goes to the bank vault: put it on workers for idle boosts, list it on the market, or sell it to the bank. */
  /* (Ryan 2026-10-15) Jewelers take as long as YOU would: a Gem Bot run of a round brilliant (57 facets × 8 s ≈ 7.6 min,
     the same as a Gem Bot run in the factory), ~10 min on the manual faceting machine, ~5 min to set a stone. Jeweler skill speeds it up. */
  var JEWEL_CUT_SECS_BOT=456, JEWEL_CUT_SECS_MANUAL=600, JEWEL_SET_SECS=300;
  function _jewelCutSecs(){ return S.gemBot ? JEWEL_CUT_SECS_BOT : JEWEL_CUT_SECS_MANUAL; }
  function _fmtMin(sec){ return sec>=60 ? (Math.round(sec/6)/10)+' min' : Math.round(sec)+' s'; }
  function _preciousBarKey(){ var k=GOLD_SILVER_ORE_IDS.find(function(id){ return (S.bars[id]||0)>0; }); if(k) return {src:'camp',k:k};
    var v=S.vault||{}; k=GOLD_SILVER_ORE_IDS.find(function(id){ return (v['bar_'+id]||0)>0; }); return k?{src:'vault',k:k}:null; }
  function _takePreciousBar(){ var b=_preciousBarKey(); if(!b) return null; if(b.src==='camp'){ S.bars[b.k]--; if(!S.bars[b.k]) delete S.bars[b.k]; S.barsCount=countMap(S.bars); } else { S.vault['bar_'+b.k]--; if(!S.vault['bar_'+b.k]) delete S.vault['bar_'+b.k]; } return b.k; }
  function _rawPreciousInBank(){ var v=S.vault||{}, inv=S.inventory||{}; return GOLD_SILVER_ORE_IDS.find(function(id){ return (v[id]||0)>0 || (inv[id]||0)>0; }); }
  function _cutGemId(){ return Object.keys(S.inventory).concat(Object.keys(S.vault||{})).find(function(k){ return k.indexOf('cut_')===0 && ((S.inventory[k]||0)+((S.vault||{})[k]||0))>0; }); }
  /** Is a work spot free for jeweler wi? The wheel seats 1, the jewelry table 2 (counting jewelers already headed there). */
  function _jStation(kind,wi){
    var on=kind==='wheel'?{toFacet:1,cutting:1}:{toBench:1,setting:1}, cap=kind==='wheel'?1:2, used=0, L=S.workerNpcs||[];
    for(var i=0;i<L.length;i++){ if(i===wi) continue; var j=L[i]&&L[i].jai; if(j && on[j.state] && workerRoleByIndex(i)==='jeweler') used++; }
    return used<cap;
  }
  /** (Ryan 2026-10-16) The two places at the jewelry table: one on the short right-hand side, one at the back long side.
   *  A jeweler keeps his place until the piece is finished. */
  function _benchSpot(W,wi){
    var a=W.jai||{}, L=S.workerNpcs||[], used={};
    for(var i=0;i<L.length;i++){ if(i===wi) continue; var j=L[i]&&L[i].jai; if(j && j.slot!=null && /^(toBench|setting)$/.test(j.state)) used[j.slot]=1; }
    if(a.slot==null || used[a.slot]) a.slot=used[0]?1:0;
    var b=S.buildings&&S.buildings.jewelry, p=b?b.position:{x:5.8,z:-((S.gridInfo&&S.gridInfo.half||5.6)+8.6)};
    return a.slot===0 ? {x:p.x+1.02, z:p.z, face:-Math.PI/2} : {x:p.x+0.1, z:p.z-0.95, face:0};
  }
  /** Does this jeweler have something to do at the wheel or the bench right now? */
  function _jewelerHasWork(W,wi){
    var a=W.jai; if(a && a.state && !/^(plan|wait)$/.test(a.state)) return true;   // mid-job
    if(a && (a.gem||a.piece||a.bar)) return true;
    var st=_jewelerSupply(), hasRough=st.rough>0, bars=!!_preciousBarKey();   // jewelry needs a gold or silver bar
    if((S.facet||S.gemBot) && hasRough && _jStation('wheel',wi)) return true;
    if(S.jewelryTable && st.cut>0 && bars && _jStation('bench',wi)) return true;
    if(!bars && _rawPreciousInBank() && S.sluice && S.furnaces) return true;     // can wash & smelt a bar for jewelry
    return false;
  }
  function _jewelerAiTick(W,wi,seat,dt,now){
    var g=W.g, b=S.buildings||{}; if(!W.jai) W.jai={state:'plan',t:0,ore:null,oreN:0,bar:null,gem:null,piece:null};
    var a=W.jai, moving=false, task='idle'; g.visible=true;
    function moveTo(tx,tz){ var dx=tx-g.position.x,dz=tz-g.position.z,d=Math.hypot(dx,dz); if(d>0.2){ var st=Math.min(d,dt*1.15); g.position.x+=dx/d*st; g.position.z+=dz/d*st; g.rotation.y=Math.atan2(dx,dz); moving=true; return false; } return true; }
    function at(bld,ox,oz){ var p=bld?bld.position:{x:0,z:0}; return {x:p.x+(ox||0)+seat*0.45,z:p.z+(oz||0)}; }
    var speed=jewelerSkillMult();
    switch(a.state){
      case 'plan':
        if(a.piece){ a.state='toBankDeposit'; break; }
        var haveBar=!!_preciousBarKey()||!!a.bar, cut=_cutGemId(), hasRough=CUTTABLE_IDS.some(function(id){ return ((S.inventory[id]||0)+((S.vault||{})[id]||0))>0; });
        var cutStock=0; Object.keys(S.vault||{}).concat(Object.keys(S.inventory||{})).forEach(function(k){ if(k.indexOf('cut_')===0) cutStock+=((S.vault||{})[k]||0)+((S.inventory||{})[k]||0); });
        // (JetFuel 2026-10-14) jewelers always cut rough stones when they have them — not only when the cut-gem shelf is empty
        // and a gold/silver bar is ready. Seat 0 prefers the bench when it can set a piece; the others keep cutting.
        // (Ryan 2026-10-16) 1 jeweler at the cutting wheel, 2 at the jewelry table. Whoever finishes cutting carries the gem
        // to the table and sets it, and the next free jeweler takes the wheel — so they rotate as each piece moves along.
        var wheelFree=_jStation('wheel',wi), benchFree=_jStation('bench',wi);
        if(a.gem && S.jewelryTable && haveBar && benchFree){ a.state='toBench'; break; }
        if((S.facet||S.gemBot) && hasRough && cutStock<40 && wheelFree && !a.gem){ a.state='toFacet'; break; }
        if(S.jewelryTable && (cut||a.gem) && haveBar && benchFree){ a.state='toBench'; break; }
        if(!haveBar && _rawPreciousInBank() && S.sluice && S.furnaces){ a.state='toBankFetch'; break; }
        if(!(S.facet||S.gemBot) && hasRough && !a._noFacetMsg){ a._noFacetMsg=true; S.hud.msg('💍 Your jewelers have rough stones to cut but no faceting machine — build one so they can cut gems'); }
        // (2026-10-16) say exactly why they're waiting, over their heads
        a.why = !(S.facet||S.gemBot) ? 'needs a faceting machine' : (!hasRough && !(cut||a.gem)) ? 'no rough stones — dig or take some from the bank' : (cutStock>=40 && !haveBar) ? '40 cut gems ready — needs gold/silver bars' : !S.jewelryTable ? 'needs the jewelry table' : !haveBar ? 'needs a gold or silver bar' : 'waiting for work';
        a.state='wait'; a.t=0; break;
      case 'wait': { var sp=_stationAnchor('jewelry'); moveTo(sp.x+seat*0.5, sp.z+0.6); task='idle'; a.t+=dt; if(a.t>8){ a.state='plan'; } break; }
      case 'toBankFetch': { if(_bankWalk(W,wi,moveTo)){ var id=_rawPreciousInBank(), n=0;
          while(id && n<5){ if((S.vault[id]||0)>0){ S.vault[id]--; if(!S.vault[id]) delete S.vault[id]; } else if(!_takeFrom(id)) break; n++; a.ore=id; id=_rawPreciousInBank(); }
          a.oreN=n; a.state=n?'toSluice':'plan'; if(n) S.hud.msg('💍 Jeweler '+(wi+1)+' took '+n+' gold/silver ore from the bank to wash'); } break; }
      case 'toSluice': { var sl=at(b.sluice,1.2,0.6); task='carryShovel'; if(moveTo(sl.x,sl.z)){ a.state='wash'; a.t=0; } break; }
      case 'wash': task='sluice'; a.t+=dt*speed; if(a.t>=8){ a.state='toFurnace'; } break;
      case 'toFurnace': { var fu=at(b.furnace,0,1.6); if(moveTo(fu.x,fu.z)){ a.state='smelt'; a.t=0; } break; }
      case 'smelt': task='furnace'; a.t+=dt*speed; if(a.t>=10){ var k=a.ore||'goldflk'; S.bars[k]=(S.bars[k]||0)+a.oreN; S.barsCount=countMap(S.bars); S.hud.msg('🔥 Jeweler '+(wi+1)+' smelted '+a.oreN+' '+(/silver/.test(k)?'silver':'gold')+' bar'+(a.oreN>1?'s':'')+' for jewelry'); a.oreN=0; a.ore=null; persist(); a.state='plan'; } break;
      case 'toFacet': { var fa=_stationAnchor('facet'); if(moveTo(fa.x,fa.z)){ a.state='cutting'; a.t=0; g.rotation.y=fa.face||0; } break; }
      case 'cutting': { var fa2=_stationAnchor('facet'); if(Math.hypot(g.position.x-fa2.x,g.position.z-fa2.z)>0.5){ a.state='toFacet'; break; } }   // (2026-10-20) walk to the stool first — never cut wherever he happens to be
        task='facet'; a.t+=dt*speed; if(a.t>=_jewelCutSecs()){ var rid=CUTTABLE_IDS.find(function(id){ return ((S.inventory[id]||0)+((S.vault||{})[id]||0))>0; });
          if(rid && _takeFrom(rid)){ a.gem='cut_'+rid; addXp(S.gemBot?8:6); S.hud.msg('💠 Jeweler '+(wi+1)+' cut a '+(CATALOG[rid]?CATALOG[rid].name:rid)+(S.gemBot?' on the GEM BOT':' at the faceting machine')); persist(); }
          a.state='plan'; } break;
      case 'toBench': { var ja=_benchSpot(W,wi); if(moveTo(ja.x,ja.z)){ if(!a.bar) a.bar=_takePreciousBar(); if(!a.gem){ var cg=_cutGemId(); if(cg && _takeFrom(cg)) a.gem=cg; }
          if(a.bar && a.gem){ a.state='setting'; a.t=0; g.rotation.y=ja.face||0; } else { a.state='plan'; a.slot=null; } } break; }
      case 'setting': task='jewelry'; a.t+=dt*speed; { var bsp=_benchSpot(W,wi); g.rotation.y=bsp.face; } W.jStage=(a.t/JEWEL_SET_SECS)<0.6?'hammer':'fit'; try{ g.userData._fit=(W.jStage==='fit'); }catch(_){} if(a.t>=JEWEL_SET_SECS){ a.piece='jewel_'+a.gem.slice(4); _noteJewelMetal(a.piece, a.bar); a.gem=null; a.bar=null; addXp(15); a.state='toBankDeposit'; } break;
      case 'toBankDeposit': { task='carryShovel'; if(_bankWalk(W,wi,moveTo)){ S.vault=S.vault||{}; S.vault[a.piece]=(S.vault[a.piece]||0)+1;
          S.hud.msg('💍 Jeweler '+(wi+1)+' finished a '+(CATALOG[a.piece]?CATALOG[a.piece].name:'piece of jewelry')+' and put it in the bank vault'); a.piece=null; persist(); try{ S.hud.refresh(); }catch(_){} a.state='plan'; } break; }
      default: a.state='plan';
    }
    g.position.y=terrainHeightAt(g.position.x,g.position.z);
    _animateRig(g.userData&&g.userData.rig, moving?'idle':task, now, dt, moving, W);
    // (2026-10-16) a label over every jeweler: what they're doing, with time left for cutting and setting
    var jb=_ensureWorkerBadge(W); if(jb){ jb.visible=true; var CS=_jewelCutSecs();
      setLiveLabel(jb, a.state==='cutting' ? '💠 Cutting '+Math.round(Math.min(1,a.t/CS)*100)+'% · '+_fmtMin(Math.max(0,(CS-a.t)/speed))
        : a.state==='setting' ? '💍 Setting '+Math.round(Math.min(1,a.t/JEWEL_SET_SECS)*100)+'% · '+_fmtMin(Math.max(0,(JEWEL_SET_SECS-a.t)/speed))
        : a.state==='wash' ? '🧺 Washing ore' : a.state==='smelt' ? '🔥 Smelting bars' : a.state==='wait' ? '⏸ '+(a.why||'waiting') : a.state==='toBankDeposit' ? '🏦 Jewelry to the bank' : a.state==='toFacet' ? '💠 Off to cut a stone' : a.state==='toBench' ? '💍 Off to the jewelry table' : '💍 Jeweler'); }
  }
  /* (Ryan 2026-10-15) What went into a piece of camp jewelry and what it's worth — shown in the bank, the backpack,
     the jewelry table and the Train Conductor. Recipe: 1 rough stone (mined) → cut at the faceting machine / Gem Bot →
     set in 1 gold or silver bar at the jewelry bench by a jeweler. */
  function _noteJewelMetal(jid, barKey){ if(!jid||!barKey) return; S.jewelMeta=S.jewelMeta||{}; var m=S.jewelMeta[jid]||(S.jewelMeta[jid]={}); m[barKey]=(m[barKey]||0)+1; }
  var _JT=[['Common',0,5,10,14,'#c9c9c9'],['Uncommon',1500,10,18,21,'#7cff9b'],['Rare',6000,18,28,30,'#5ab0ff'],['Epic',20000,28,40,45,'#c77dff'],['Legendary',60000,40,60,60,'#ffb627']];
  function _jewelTier(goldV){ var i=0; for(var k=0;k<_JT.length;k++) if(goldV>=_JT[k][1]) i=k; var t=_JT[i], nx=_JT[i+1], lo=Math.max(50,t[1]), hi=nx?nx[1]:t[1]*10, f=Math.max(0,Math.min(1,Math.log(Math.max(1,goldV)/lo)/Math.log(hi/lo)));
    return {name:t[0], boost:Math.round(t[2]+(t[3]-t[2])*f), days:t[4], color:t[5]}; }
  function _jewelBreakdown(jid){
    var g=String(jid).slice(6), R=CATALOG[g], C=CATALOG['cut_'+g], J=CATALOG[jid]; if(!R||!J) return null;
    var mix=(S.jewelMeta||{})[jid]||{}, keys=Object.keys(mix).filter(function(k){ return mix[k]>0 && CATALOG[k]; }), n=keys.reduce(function(t,k){ return t+mix[k]; },0);
    var barVal=n ? keys.reduce(function(t,k){ return t+CATALOG[k].value*_barMult(k)*mix[k]; },0)/n : (CATALOG.goldflk?CATALOG.goldflk.value*_barMult('goldflk'):24);
    var metalTxt=n ? keys.map(function(k){ return (/silver/.test(k)?'silver':'gold')+' ('+CATALOG[k].name+') ×'+mix[k]; }).join(', ') : 'gold or silver bar';
    var labourMin=(_jewelCutSecs()+JEWEL_SET_SECS)/jewelerSkillMult()/60, labour=labourMin*CREW.WAGE;
    var cost=R.value+barVal+labour, sale=J.value*0.92*levelMult()*marketMult(), tier=_jewelTier(J.value*10);
    return {name:J.name, rough:R.value, roughName:R.name, cutVal:C?C.value:Math.round(R.value*2.5), cutAdd:(C?C.value:R.value*2.5)-R.value, bar:barVal, metal:metalTxt, labour:labour, labourMin:labourMin, cost:cost, value:J.value, sale:sale, profit:sale-cost, tier:tier, goldValue:J.value*10};
  }
  function _jewelDetailsHtml(jid, qty, open){
    var B=_jewelBreakdown(jid); if(!B) return '';
    var r=function(a,b,c){ return '<tr><td style="padding:2px 4px;color:#bba">'+a+'</td><td style="padding:2px 4px;text-align:right;color:'+(c||'#eee')+';white-space:nowrap">'+b+'</td></tr>'; }, f=function(v){ return '⚡'+(Math.round(v*100)/100).toLocaleString(); };
    return '<details'+(open?' open':'')+' style="margin:2px 0 8px;padding:6px 8px;border-radius:9px;background:rgba(255,216,107,.05);border:1px solid rgba(255,216,107,.2);font-size:11.5px">'
      +'<summary style="cursor:pointer;color:#ffd86b;font-weight:800">💍 '+_esc(B.name)+(qty>1?' ×'+qty:'')+' — worth '+f(B.value)+' each · sells for ≈ '+f(B.sale)+' <span style="color:'+B.tier.color+'">· '+B.tier.name+'</span></summary>'
      +'<table style="width:100%;border-collapse:collapse;margin-top:4px">'
      +'<tr><td colspan="2" style="color:#9cc8ff;font-weight:700;padding:3px 4px 1px">What went into it</td></tr>'
      +r('💎 1 rough '+_esc(B.roughName)+' (mined on your claim)', f(B.rough))
      +r('💠 Cutting it (faceting machine / Gem Bot): '+f(B.rough)+' → '+f(B.cutVal), '+'+f(B.cutAdd)+' value', '#7cff9b')
      +r('🧱 Metal setting: 1 '+_esc(B.metal), f(B.bar))
      +r('👷 Jeweler time: ~'+_fmtMin(B.labourMin*60)+' (cutting '+_fmtMin(_jewelCutSecs()/jewelerSkillMult())+(S.gemBot?' on the Gem Bot':' by hand')+' + setting '+_fmtMin(JEWEL_SET_SECS/jewelerSkillMult())+') at ⚡'+CREW.WAGE+'/min wage', f(B.labour))
      +'<tr style="border-top:1px solid rgba(255,255,255,.12)">'+'<td style="padding:3px 4px;color:#fff;font-weight:700">Total cost of materials & labour</td><td style="padding:3px 4px;text-align:right;color:#ff9a7a;font-weight:700">'+f(B.cost)+'</td></tr>'
      +'<tr><td colspan="2" style="color:#9cc8ff;font-weight:700;padding:6px 4px 1px">What it\'s worth</td></tr>'
      +r('💍 Jewelry value (4.5× the rough stone)', f(B.value), '#ffd86b')
      +r('🏦 Sold at the Bank (−8% assay fee, ×'+levelMult().toFixed(2)+' level, ×'+marketMult().toFixed(2)+' market)', f(B.sale), '#7cff9b')
      +r('📈 Profit over its cost', (B.profit>=0?'+':'')+f(B.profit), B.profit>=0?'#7cff9b':'#ff9a7a')
      +r('👷 Or give it to a worker: <span style="color:'+B.tier.color+'">'+B.tier.name+'</span> (worth '+Math.round(B.goldValue).toLocaleString()+' gold)', '+'+B.tier.boost+'% crew output for '+B.tier.days+' days', '#c9a8ff')
      +'</table></details>';
  }
  function _jewelDetailsEl(jid, qty){ var d=document.createElement('div'); d.innerHTML=_jewelDetailsHtml(jid, qty); return d.firstChild||d; }
  function facetStep(){ if(!hasJeweler()){ S.hud.msg('Assign a jeweler worker at the Train Conductor first'); return; }
    if(!S.facetJob){ var id=_firstRough(); if(!id){ S.hud.msg('No rough gems — dig the rock mine'); return; } S.facetJob={gemId:id,step:0}; }
    if(S.stamina<4){ S.hud.msg('💪 Cutting takes focus — rest first (Merchant ⚡10)'); return; }
    S.stamina-=4; S.facetJob.step++; addXp(3);
    if(S.facetJob.step>=FACET_STEPS.length){ _finishCut(S.facetJob.gemId); S.facetJob=null; addXp(6); }
    persist(); S.hud.refresh(); openBuilding('facet'); }
  function buildGemBot(){ if(S.gemBot)return; if(!_spendBars(15)){ S.hud.msg("Merlin's GEM BOT needs 15 🧱 bars"); return; }
    S.gemBot=true; if(S.gemBotMesh)setGhost(S.gemBotMesh,false); persist(); S.hud.refresh();
    S.hud.msg("🤖 MERLIN'S GEM BOT built — tedious cuts automated, "+GEMBOT_SHAPES.length+' designs loaded!'); openBuilding('facet'); }
  function facetGems(){ if(!S.gemBot){ facetStep(); return; }
    var cut=0;
    CUTTABLE_IDS.forEach(function(id){ var n=S.inventory[id]||0; for(var i=0;i<n;i++){ _finishCut(id); cut++; } });
    if(!cut){ S.hud.msg('No rough gems in your backpack — dig the rock mine or the crystal cavern'); return; }
    addXp(cut*8); persist(); S.hud.refresh(); S.hud.msg('🤖 GEM BOT faceted '+cut+' gem'+(cut>1?'s':'')+' automatically'); openBuilding('facet'); }
  function craftJewelry(){ var made=0, cuts=Object.keys(S.inventory).filter(function(k){return k.indexOf('cut_')===0;});
    cuts.forEach(function(k){ while(S.inventory[k]>0 && S.barsCount>0){ S.inventory[k]--; if(!S.inventory[k])delete S.inventory[k]; var mk=GOLD_SILVER_ORE_IDS.find(function(x){ return (S.bars[x]||0)>0; })||Object.keys(S.bars).find(function(x){ return S.bars[x]>0; }); _spendBars(1);
      var jid='jewel_'+k.slice(4); _noteJewelMetal(jid, mk); S.inventory[jid]=(S.inventory[jid]||0)+1; made++; } });
    if(!made){ S.hud.msg('Jewelry needs 💠 cut gems + 🧱 bars'); return; }
    addXp(made*15); persist(); S.hud.refresh(); S.hud.msg('💍 Crafted '+made+' piece'+(made>1?'s':'')+' of jewelry!'); openBuilding('jewelry'); }
  function trainCrew(){ var t=S.workerTier||1; if(t>=CREW.MAX_TIER){ S.hud.msg('Crew training is maxed (tier '+CREW.MAX_TIER+' — miners ×'+crewMult(CREW.MAX_TIER).toFixed(2)+').'); openBuilding('train'); return; }
    var c3=EP(Math.round(CREW.TIER_COST*Math.pow(t,1.5))); if(playerEnergy()<c3){ S.hud.msg('Need ⚡'+c3); openBuilding('train'); return; }
    _localEnergy-=c3; _tmBk('Crew training', -c3); S.workerTier=t+1; persist(); S.hud.refresh(); S.hud.msg('📈 Crew trained to tier '+S.workerTier+' — miners now ×'+crewMult().toFixed(2)); openBuilding('train'); }
  function buildHouse(){ if(workerCap()>=CREW.MAX_WORKERS){ S.hud.msg('🏠 You already have beds for the full crew of '+CREW.MAX_WORKERS+'.'); return; }
    if(S.houseJob){ S.hud.msg('🔨 A bunkhouse is already going up — ready in '+_fmtDur(S.houseJob.readyAt-Date.now())); return; }
    var C=houseCost(S.houses||0);
    if(S.wood<C.wood||S.barsCount<C.bars){ S.hud.msg('Bunkhouse needs '+C.wood+' 🪵 wood + '+C.bars+' 🧱 bars'); return; }
    if(playerEnergy()<C.tm){ S.hud.msg('Need ⚡'+C.tm+' Energy for the builders'); return; }
    if(playerGold()<C.gold){ S.hud.msg('Need 💰'+C.gold.toLocaleString()+' gold to pay the builders'); return; }
    var builders=[]; for(var bi=0;bi<(S.workerNpcs||[]).length && builders.length<2;bi++){ var rl=workerRoleByIndex(bi); if(rl==='mine'||rl==='jeweler'||rl==='idle') builders.push(bi); }
    if(builders.length<2){ S.hud.msg('🔨 It takes 2 miners or jewelers to build a bunkhouse — you need at least 2 on the crew'); return; }
    var api=_gapi(), pl=S.plot&&S.plot.player; if(!api||!pl||!pl.userId){ S.hud.msg('Sign in to pay the builders'); return; }
    api.post('/camp/pay-gold',{userId:pl.userId, plotId:S.profile&&S.profile.plotId, gold:C.gold, reason:'Bunkhouse builders\' wages'}).then(function(r){
      if(!r||!r.ok){ S.hud.msg('🔨 '+((r&&r.error)||'Could not pay the builders')); return; }
      var lp=_livePlayer(); if(lp && isFinite(r.gold)) lp.gold=Number(r.gold);
      S.wood-=C.wood; _spendBars(C.bars); _localEnergy-=C.tm; _tmBk('Bunkhouse builders', -C.tm);
      var ms=C.mins*60000; S.houseJob={ readyAt:Date.now()+ms, total:ms, builders:builders };
      persist(); S.hud.refresh(); S.hud.msg('🔨 Workers '+(builders[0]+1)+' & '+(builders[1]+1)+' put down their tools and started the bunkhouse (💰'+C.gold.toLocaleString()+' + ⚡'+C.tm+' wages) — ready in '+_fmtDur(ms)); openBuilding('train');
    }).catch(function(){ S.hud.msg('🔨 Could not reach the bank to pay the builders — try again'); }); }
  function _finishHouse(){ _removeHouseFrame(); (S.workerNpcs||[]).forEach(function(w){ if(w) w._bp=0; }); S.houseJob=null; S.houses++;
    var _bh=_bunkhousePos();
    (S.houseMeshes=S.houseMeshes||[]).push(cabinMesh(S.scene, _bh.x-(S.houses-1)*4.6, _bh.z, S.houses-1));
    addXp(10); persist(); S.hud.refresh(); S.hud.msg('🏠 Your crew finished the bunkhouse behind the tracks — beds for '+workerCap()+' workers. The builders are back at work.'); }
  /** (Ryan 2026-10-16) Builders go round the front of the train (never through it), cross the tracks and work on a
   *  timber frame that rises on the site as the job progresses — hammering, with "🔨 Building 63%" over their heads. */
  function _houseSite(){ var bh=_bunkhousePos(); return { x: bh.x-(S.houses||0)*4.6, z: bh.z }; }
  function _houseFrame(J){
    var site=_houseSite(), THREE=S.THREE;
    if(!S._houseFrame){ var g=new THREE.Group(), wood=new THREE.MeshStandardMaterial({color:0x9a6a3a,roughness:0.9}), dark=new THREE.MeshStandardMaterial({color:0x6b4a2a,roughness:1});
      g.add(new THREE.Mesh(new THREE.BoxGeometry(3.4,0.12,2.6),dark));                                  // floor
      [[-1.6,-1.2],[1.6,-1.2],[-1.6,1.2],[1.6,1.2],[0,-1.2],[0,1.2]].forEach(function(p){ var m=new THREE.Mesh(new THREE.BoxGeometry(0.14,2.2,0.14),wood); m.position.set(p[0],1.1,p[1]); m.userData.post=true; g.add(m); });
      var walls=new THREE.Group(); walls.name='walls';
      for(var i=0;i<8;i++){ var pl=new THREE.Mesh(new THREE.BoxGeometry(3.3,0.22,0.06),wood); pl.position.set(0,0.2+i*0.26,-1.22); walls.add(pl); var pl2=pl.clone(); pl2.position.z=1.22; walls.add(pl2); }
      g.add(walls); var stack=new THREE.Mesh(new THREE.BoxGeometry(1.2,0.35,0.5),wood); stack.position.set(2.4,0.18,1.4); g.add(stack);   // lumber pile
      g.position.set(site.x,terrainHeightAt(site.x,site.z),site.z); S.scene.add(g); S._houseFrame=g; }
    var f=Math.max(0,Math.min(1,1-(J.readyAt-Date.now())/Math.max(1,J.total||1))), W=S._houseFrame.getObjectByName('walls');
    if(W) W.children.forEach(function(pl,k){ pl.visible = k/W.children.length < f; });
    return f;
  }
  /** Rail-line coordinates: lx along the rails (they run from lx −70 out west to +10 at the end behind the bank),
   *  lz across them (camp side > 0). */
  function _trackLocal(x,z){ var T=S.trainGroup, h=(S.gridInfo&&S.gridInfo.half)||5.6, px=T?T.position.x:-(h+4), pz=T?T.position.z:-(h+12), th=T?T.rotation.y:0.35, dx=x-px, dz=z-pz;
    return { lx: dx*Math.cos(th)-dz*Math.sin(th), lz: dx*Math.sin(th)+dz*Math.cos(th) }; }
  function _trackWorld(lx,lz){ var T=S.trainGroup, h=(S.gridInfo&&S.gridInfo.half)||5.6, px=T?T.position.x:-(h+4), pz=T?T.position.z:-(h+12), th=T?T.rotation.y:0.35;
    return { x: px+lx*Math.cos(th)+lz*Math.sin(th), z: pz-lx*Math.sin(th)+lz*Math.cos(th) }; }
  /** Walking somewhere past the bank? Go round it by its corners instead of straight through the walls. */
  function _aroundBank(gx,gz,tx,tz){
    var b=S.buildings&&S.buildings.bank, F=b&&b.userData.foot; if(!F) return null;
    var th=b.rotation.y, c=Math.cos(th), sn=Math.sin(th), hw=F.hw+0.55, hd=F.hd+0.55;
    function loc(x,z){ var dx=x-b.position.x, dz=z-b.position.z; return { x: dx*c-dz*sn, z: dx*sn+dz*c }; }
    var a=loc(gx,gz), t=loc(tx,tz), hit=false;
    for(var i=1;i<12 && !hit;i++){ var f=i/12, px=a.x+(t.x-a.x)*f, pz=a.z+(t.z-a.z)*f; if(Math.abs(px)<hw && Math.abs(pz)<hd) hit=true; }
    if(!hit) return null;
    var sd=(a.x+t.x)>=0?1:-1, cx=sd*(hw+0.7), wpL;
    if(a.z<hd && Math.abs(a.x)<hw+0.6) wpL={x:cx, z:Math.max(-hd-0.7, Math.min(hd+0.7, a.z<0?-hd-0.7:a.z))};   // behind/beside: out to the side first
    else wpL={x:cx, z:(t.z>a.z?1:-1)*(hd+0.7)};                                                              // then round the front/back corner
    if(Math.abs(a.x-wpL.x)<0.25 && Math.abs(a.z-wpL.z)<0.25) wpL={x:cx, z:(t.z>0?1:-1)*(hd+0.7)};
    return _bLocal(b, wpL.x, wpL.z);
  }
  /** (Ryan 2026-10-16) Workers banking ore form one tidy line out of the bank's front door: the first in line hands his
   *  finds to the teller, then steps aside and the line moves up. Returns {x,z,first} — the spot he should stand on. */
  function _bankQueueSpot(wi){
    var Q=S._bankQ||(S._bankQ=[]); if(Q.indexOf(wi)<0) Q.push(wi);
    var b=S.buildings&&S.buildings.bank, F=b&&b.userData.foot, k=Q.indexOf(wi);
    if(!b||!F){ var p=_bankApproachPos(); return {x:p.x, z:p.z+k*0.9, first:k===0}; }
    var col=Math.floor(k/8), row=k%8, cx=col===0?0:(col%2?1:-1)*Math.ceil(col/2)*0.95;   // 8 per line, then a second line beside it
    var p2=_bLocal(b, cx, F.hd+1.0+row*0.9+(col?0.9:0)); return {x:p2.x, z:p2.z, first:k===0};
  }
  function _bankQueueLeave(wi){ var Q=S._bankQ; if(!Q) return; var i=Q.indexOf(wi); if(i>=0) Q.splice(i,1); }
  /** Walk to the line at the bank (around the building, never through it). True once he's at the teller. */
  function _bankWalk(W,wi,moveTo,speed){
    var g=W.g, q=_bankQueueSpot(wi), wp=_aroundBank(g.position.x,g.position.z,q.x,q.z);
    if(wp){ moveTo(wp.x,wp.z,speed); W._inQueue=false; return false; }
    var there=moveTo(q.x,q.z,speed); W._inQueue=there && !q.first;
    if(there && W.g){ var b=S.buildings&&S.buildings.bank; if(b) g.rotation.y=Math.atan2(b.position.x-g.position.x, b.position.z-g.position.z); }
    return there && q.first;
  }
  /** A worker left behind the tracks (after building) walks back round the front of the train, not through it. */
  function _backOverTracks(W,dt,now){ var g=W&&W.g; if(!g||!S.gridInfo) return false;
    if(W.ai && /^(rest|toRest)$/.test(W.ai.state||'')) { W._back=0; return false; }   // resting in the bunkhouse is fine
    // (2026-10-16) uses the real rail line (it runs at an angle and ends just behind the bank): only workers truly on the
    // far side of the rails walk round the rails' east end — drill crews out east were wrongly marched behind the bank
    var tl=_trackLocal(g.position.x,g.position.z);
    if(!(tl.lz<-0.6 && tl.lx>-70 && tl.lx<10.5)) { W._back=0; W._backT0=0; return false; }
    /* (JetFuel 2026-10-20) workers stepping out of the bunkhouse at load sometimes hung on the rails by the bank corner:
       if one makes no headway for 2.5 s he takes the next waypoint, and after 20 s he is simply placed on the camp side. */
    if(!W._backT0){ W._backT0=now; W._backPt={x:g.position.x,z:g.position.z,t:now}; }
    if(now-W._backT0>20000){ var cs=_trackWorld(Math.min(9,Math.max(-60,tl.lx)),2.8); g.position.x=cs.x; g.position.z=cs.z; W._back=0; W._backT0=0; return false; }
    if(Math.hypot(g.position.x-W._backPt.x,g.position.z-W._backPt.z)>0.3) W._backPt={x:g.position.x,z:g.position.z,t:now};
    else if(now-W._backPt.t>2500){ W._back=Math.min(3,(W._back||1)+1); W._backPt={x:g.position.x,z:g.position.z,t:now}; if(W._back>=3){ var cs2=_trackWorld(13,2.8); g.position.x=cs2.x; g.position.z=cs2.z; W._back=0; W._backT0=0; return false; } }
    W._back=W._back||1; var wp = W._back===1 ? _trackWorld(13,-2.6) : _trackWorld(13,2.6), wb=_aroundBank(g.position.x,g.position.z,wp.x,wp.z), det=!!wb; if(wb) wp=wb;
    var dx=wp.x-g.position.x, dz=wp.z-g.position.z, d=Math.hypot(dx,dz);
    if(d>0.2){ var st=Math.min(d,dt*1.4); g.position.x+=dx/d*st; g.position.z+=dz/d*st; g.rotation.y=Math.atan2(dx,dz); }
    else if(!det) W._back++;
    g.position.y=terrainHeightAt(g.position.x,g.position.z); _animateRig(g.userData&&g.userData.rig,'idle',now,dt,d>0.2,W);
    return W._back<3; }
  function _removeHouseFrame(){ if(S._houseFrame){ try{ S.scene.remove(S._houseFrame); }catch(_){} S._houseFrame=null; } }
  function _builderTick(W,wi,dt,now){ var J=S.houseJob; if(!J || (J.builders||[]).indexOf(wi)<0) return false;
    if(now>=J.readyAt){ _removeHouseFrame(); _finishHouse(); return false; }
    var f=_houseFrame(J), g=W.g, site=_houseSite(), side=J.builders.indexOf(wi)?1:-1, h=(S.gridInfo&&S.gridInfo.half)||5.6;
    var tx=site.x+side*1.9, tz=site.z+0.4;
    W._bp=W._bp||0;                                           // 0 → round the east end of the rails (camp side), 1 → far side, 2 → to the site
    if(W._bp===0 && _trackLocal(g.position.x,g.position.z).lz<-0.6) W._bp=2;   // already on the far side
    var wp = W._bp===0 ? _trackWorld(13,2.6) : W._bp===1 ? _trackWorld(13,-2.6) : {x:tx, z:tz};
    var wb=_aroundBank(g.position.x,g.position.z,wp.x,wp.z); if(wb) wp={x:wb.x,z:wb.z,_detour:true};
    var dx=wp.x-g.position.x, dz=wp.z-g.position.z, d=Math.hypot(dx,dz), moving=d>0.2;
    g.visible=true;
    if(moving){ var st=Math.min(d,dt*1.4); g.position.x+=dx/d*st; g.position.z+=dz/d*st; g.rotation.y=Math.atan2(dx,dz); }
    else if(wp._detour){}
    else if(W._bp<2) W._bp++;
    else g.rotation.y=Math.atan2(site.x-g.position.x, site.z-g.position.z);   // face the frame
    g.position.y=terrainHeightAt(g.position.x,g.position.z);
    var working=!moving && W._bp>=2;
    _animateRig(g.userData&&g.userData.rig, working?'build':'idle', now, dt, moving, W);
    var badge=_ensureWorkerBadge(W); if(badge){ badge.visible=true; setLiveLabel(badge, working ? '🔨 Building '+Math.round(f*100)+'% · '+_fmtDur(J.readyAt-Date.now()) : '🔨 Off to build the bunkhouse'); }
    return true; }
  function layTracks(){ if(S.tracks)return; if((S.steelBars||0)<4||S.wood<10){ S.hud.msg('Tracks need 4 🛤️ steel bars + 10 🪵 wood'); return; }
    S.steelBars-=4; S.wood-=10; S.tracks=true; S.rockReserve=(S.rockReserve||0)+140; layTrackVisual(S.scene,S.gridInfo.half); if(S.mineType==='rock') _buildRockHaulTracks(S.scene,S.gridInfo.CELL,S.gridInfo.half); addXp(12); persist();
    S.hud.msg('🛤️ Haul tracks laid — the tunnel maze now carries ore out faster and gem yields +25%!'); openBuilding('portal'); }
  function loadCart(){
    if(!S.tracks){ S.hud.msg('🛤️ Lay cart tracks first at the portal'); return; }
    if(S.cartTripAt && S.cartTripAt>Date.now()){ S.hud.msg('🛤️ Cart is still running — wait '+Math.ceil((S.cartTripAt-Date.now())/1000)+'s'); return; }
    if(countMap(S.cartLoad)>0){ S.hud.msg('🛤️ Cart still has ore from last trip — wait for it to arrive at the ore pile'); return; }
    // Load all rock mine inventory (ore + rough gems) into the cart
    var oreKeys=Object.keys(S.inventory).filter(function(id){ return CATALOG[id]||id.indexOf('cut_')===0; });
    if(!oreKeys.length){ S.hud.msg('Nothing in backpack to load — dig the rock mine first'); return; }
    var fuelNeed=1;
    if((S.fuel||0)<fuelNeed){ S.hud.msg('⛽ Need '+fuelNeed+' fuel to power the cart winch (refine at the furnace)'); return; }
    S.fuel=Math.max(0,S.fuel-fuelNeed);
    oreKeys.forEach(function(id){ S.cartLoad[id]=(S.cartLoad[id]||0)+S.inventory[id]; S.invCount-=S.inventory[id]; delete S.inventory[id]; });
    var count=countMap(S.cartLoad);
    // 8 seconds per trip (one-way); player can collect from pile after trip
    S.cartTripStartAt=Date.now(); S.cartTripAt=S.cartTripStartAt+8000;
    persist(); S.hud.refresh();
    S.hud.msg('🛤️ Loaded '+count+' items — cart heading to ore pile (8s). Cost ⛽1 fuel.'); openBuilding('portal'); }
  function collectOrePile(){
    var pileCount=countMap(S.cartPile);
    if(!pileCount){ S.hud.msg('🪨 The ore pile is empty — load the cart to bring ore out of the mine'); return; }
    var free=S.backpackCap-S.invCount;
    if(free<=0){ S.hud.msg('🎒 Backpack full — sell ore first'); return; }
    var taken=0;
    Object.keys(S.cartPile).forEach(function(id){
      if(free<=0) return;
      var n=Math.min(S.cartPile[id],free);
      S.inventory[id]=(S.inventory[id]||0)+n; S.cartPile[id]-=n; S.invCount+=n; free-=n; taken+=n;
      if(!S.cartPile[id]) delete S.cartPile[id];
    });
    addXp(Math.ceil(taken/3)); persist(); S.hud.refresh();
    S.hud.msg('🪨 Collected '+taken+' item'+(taken>1?'s':'')+' from the ore pile'); openBuilding('orePile'); }
  function buildJewelryTable(){
    if(S.jewelryTable) return;
    if(S.barsCount<4){ S.hud.msg('Jewelry table needs 4 🧱 bars + 5 🪵 wood'); return; }
    if(S.wood<5){ S.hud.msg('Jewelry table needs 4 🧱 bars + 5 🪵 wood (have '+S.wood+' wood)'); return; }
    _spendBars(4); S.wood-=5; S.jewelryTable=true;
    // Un-ghost the top mesh on the jewelry table
    if(S.buildings.jewelry) setGhost(S.buildings.jewelry,false);
    addXp(8); persist(); S.hud.refresh();
    S.hud.msg('💍 Jewelry crafting table built — set cut gems in gold/silver settings here!'); openBuilding('jewelry'); }
  function passOut(){
    var p=S.miner.position;
    var fee=Math.min(20, playerEnergy());
    _localEnergy=Math.max(0,_localEnergy-20); _tmBk('Rescued after passing out', -20);
    if(S.invCount>0){ S.sack={inv:S.inventory,count:S.invCount,pos:{x:p.x,y:p.y,z:p.z}}; S.inventory={}; S.invCount=0; _spawnSackMesh(p.x,p.y,p.z); }
    S.stamina=Math.round(S.staminaMax*0.4);
    // Place the player at the mine entrance cell (inside the tunnel for rock, surface edge for sand/gem)
    var _gi=S.gridInfo;
    var _safeZ=_gi?(S.mineType==='rock'?_gi.half-_gi.CELL*0.5:(S.mineType==='gem'?35:_gi.half+4)):6;
    S.miner.position.set(0,0,_safeZ);
    persist(); S.hud.refresh();
    S.hud.msg('😵 You passed out in the mine! Rescue fee ⚡'+fee+'. Your sack of ore is still down there — go get it.');
  }
  function _spawnSackMesh(x,y,z){ var THREE=S.THREE;
    if(S.sackMesh){ S.scene.remove(S.sackMesh); }
    var m=new THREE.Mesh(new THREE.SphereGeometry(0.3,8,6),new THREE.MeshStandardMaterial({color:0x7a5c34,roughness:1}));
    m.scale.y=1.2; m.position.set(x,y+0.3,z); m.castShadow=true; m.userData={sack:true}; S.scene.add(m); S.sackMesh=m; }
  function recoverSack(){ if(!S.sack) return;
    var free=S.backpackCap-S.invCount, take=Math.min(free,S.sack.count);
    if(take<=0){ S.hud.msg('🎒 Backpack full — sell first, then come back for the sack'); return; }
    var inv=S.sack.inv; Object.keys(inv).forEach(function(k){ var n=Math.min(inv[k],take-0); if(n>0&&take>0){ var m=Math.min(inv[k],take); S.inventory[k]=(S.inventory[k]||0)+m; inv[k]-=m; take-=m; S.invCount+=m; S.sack.count-=m; if(!inv[k])delete inv[k]; } });
    if(S.sack.count<=0){ S.sack=null; if(S.sackMesh){S.scene.remove(S.sackMesh);S.sackMesh=null;} S.hud.msg('🎒 Sack recovered!'); }
    else S.hud.msg('🎒 Took what fits — the rest stays in the sack');
    persist(); S.hud.refresh(); }
  function buyStamina(){ var c=EP(10); if(playerEnergy()<c){S.hud.msg('Need ⚡'+c+' Energy');return;} _localEnergy-=c; _tmBk('Stamina refill', -c); S.stamina=S.staminaMax; S.hud.refresh(); S.hud.msg('💪 Fully rested — ⚡10'); }
  /* (bug report 2026-10-19) at most 24 trees on a plot (grown + saplings), and one new sapling every 10 minutes */
  var TREE_MAX=24, PLANT_GAP_MS=10*60000;
  function _plantKey(){ return 'tmPlant_'+((S.plot&&S.plot.plotId)||''); }
  function buySeed(){ var c=EP(15);
    var nT=(S.trees||[]).length+(S.saplings||[]).length; if(nT>=TREE_MAX){ S.hud.msg('🌲 This plot already has '+nT+' trees — the most it can hold is '+TREE_MAX+'. Chop some for wood and they regrow.'); return; }
    var last=Number(lsGet(_plantKey(),0))||0, wait=last+PLANT_GAP_MS-Date.now(); if(wait>0){ S.hud.msg('🌱 The ground needs a rest — you can plant another sapling in '+_fmtDur(wait)+'.'); return; }
    if(playerEnergy()<c){S.hud.msg('Need ⚡'+c);return;} if(!_findTreeSpot(null)){ S.hud.msg('🌱 There\'s no clear ground for another tree right now (trees never grow through buildings, drills, furnaces or people). Nothing was charged.'); return; } _localEnergy-=c; _tmBk('Seeds', -c); plantSapling(); lsSet(_plantKey(), Date.now()); persist(); }
  /* (Ryan 2026-10-15) Trees only grow where a tree makes sense: never through a building, bunkhouse, drill, furnace,
     well, oil rig or mine entrance, not in the sand pit or the campfire, not on top of a worker or townsperson, and
     not crowding another tree. A full-grown pine's crown is ~1.6 wide, so the whole crown has to fit in the clear. */
  function _treeSpotOk(x,z,self,ignorePeople){
    var h=S.gridInfo?S.gridInfo.half:5.6, i, k, d;
    if(Math.abs(x)<h+1.4 && Math.abs(z)<h+1.4) return false;                                   // the sand pit
    if(Math.hypot(x+2.6,z-(h+3.2))<2.6) return false;                                           // the campfire & its seats
    for(i=0;i<9;i++){ var a=i/8*Math.PI*2, rr=i===8?0:1.7; if(_campBlocked(x+Math.cos(a)*rr, z+Math.sin(a)*rr)) return false; }
    var B=S.buildings||{}, all=Object.keys(B).map(function(q){ return B[q]; }).concat(S.houseMeshes||[]);
    for(i=0;i<all.length;i++){ var g=all[i]; if(!g||!g.position) continue; var f=g.userData&&g.userData.foot, need=f?Math.max(f.hw,f.hd)+2.2:3.0;
      if(Math.hypot(x-g.position.x,z-g.position.z)<need) return false; }
    var trees=(S.trees||[]).concat(S.saplings||[]);
    for(i=0;i<trees.length;i++){ var t=trees[i]; if(!t||t===self) continue; if(Math.hypot(x-t.position.x,z-t.position.z)<2.4) return false; }
    if(ignorePeople) return true;
    var people=(S.npcs||[]).map(function(n){ return n.g; }).concat((S.workerNpcs||[]).map(function(w){ return w.g; }));
    for(k=0;k<people.length;k++){ var p=people[k]; if(!p||!p.position) continue; d=Math.hypot(x-p.position.x,z-p.position.z); if(d<1.8) return false; }
    if(S.miner && Math.hypot(x-S.miner.position.x,z-S.miner.position.z)<1.6) return false;
    return true;
  }
  /** A clear spot for a new tree: tries rings around the camp, nearest first; null when nowhere is clear. */
  function _findTreeSpot(self,ignorePeople){
    var h=S.gridInfo?S.gridInfo.half:5.6;
    for(var ring=0;ring<8;ring++){ var r=h+5+ring*1.6, tries=10+ring*4, off=Math.random()*Math.PI*2;
      for(var t=0;t<tries;t++){ var a=off+t/tries*Math.PI*2, x=Math.cos(a)*r, z=Math.sin(a)*r+h*0.3; if(_treeSpotOk(x,z,self,ignorePeople)) return {x:x,z:z}; } }
    return null;
  }
  /** Trees that ended up inside something built later (a new drill, furnace or bunkhouse) are replanted somewhere clear. */
  function _relocateBlockedTrees(){
    (S.trees||[]).concat(S.saplings||[]).forEach(function(t){ if(!t||!t.position) return; if(_treeSpotOk(t.position.x,t.position.z,t,true)) return;
      // a person standing under it is not a reason to move a grown tree
      var p=_findTreeSpot(t,true); if(p){ t.position.x=p.x; t.position.z=p.z; t.position.y=terrainHeightAt(p.x,p.z); } });
  }
  function plantSapling(){ var THREE=S.THREE, gi=S.gridInfo;
    var spot=_findTreeSpot(null);
    if(!spot){ S.hud.msg('🌱 No clear ground for a tree right now.'); return; }
    var g=new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.05,0.08,0.5,6),0x6b4423,0,0.25,0));
    g.add(mesh(new THREE.ConeGeometry(0.3,0.6,8),0x3f9c4f,0,0.75,0));
    g.scale.set(0.4,0.4,0.4); g.position.set(spot.x,terrainHeightAt(spot.x,spot.z),spot.z);
    S.scene.add(g); g.userData={sapling:true, growT:120, maxT:120};
    S.saplings.push(g); S.hud.msg('🌱 Sapling planted — water it at the well to speed growth'); }
  function fillBucket(){ if(!S.wellDug){ S.hud.msg('⛏️ Dig the well first'); return; } if(S.waterBkt>=2){ S.hud.msg('🪣 Buckets are full'); return; } S.waterBkt=2; persist(); S.hud.refresh(); S.hud.msg('🪣 Buckets filled with well water'); openBuilding('well'); }
  function waterSapling(g){ if(S.waterBkt<=0){ S.hud.msg('🪣 No water — fill your bucket at the well'); return; }
    S.waterBkt--; g.userData.growT=Math.max(0,g.userData.growT-45); persist(); S.hud.msg('💧 Watered — the sapling shoots up'); }
  /* ── Shop & inventory UI helpers ─────────────────────────────────────────── */
  function _esc(t){ return String(t==null?'':t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  // a little ingot in the metal's own colour (the 🧱 emoji made every bar look the same)
  var _BARC={goldflk:['#ffe27a','#c99512'],goldnug:['#ffe27a','#c99512'],goldvein:['#ffe27a','#c99512'],gold:['#ffe27a','#c99512'],silver:['#f2f4f6','#9aa1a8'],copper:['#f0a875','#9a5228'],iron:['#9ea3a9','#4b4f55'],platinum:['#eef1f4','#a7adb4'],steel:['#c3cad1','#6b737b']};
  function _barIc(id){ var k=String(id||'').replace(/^bar_/,''), c=_BARC[k]||['#c9b28a','#7a6648'];
    return '<span style="display:inline-block;width:30px;height:15px;margin-top:6px;border-radius:3px 3px 4px 4px;background:linear-gradient(180deg,'+c[0]+','+c[1]+');clip-path:polygon(14% 0,86% 0,100% 100%,0 100%);box-shadow:inset 0 2px 0 rgba(255,255,255,.55),0 2px 3px rgba(0,0,0,.5)"></span>'; }
  function _barName(id){ var k=String(id||'').replace(/^bar_/,''); return ({goldflk:'Gold',goldnug:'Gold',goldvein:'Gold',silver:'Silver',copper:'Copper',iron:'Iron',platinum:'Platinum',steel:'Steel'})[k]||((CATALOG[k]&&CATALOG[k].name)||k).replace(/\s*(ore|flakes|nugget|vein)$/i,''); }
  // real mineral / gem pictures (tm-gemart.js) for catalog items — tap one for its 360° view
  function _catId(name){ for(var k in CATALOG){ if(CATALOG[k].name===name) return k; } return null; }
  function _gi(k, px){ var c=CATALOG[k]; var h=(window.tmGemImg&&c)?window.tmGemImg({id:k,name:c.name},px||18):''; return h||(c?c.emoji:'📦'); }
  function _slot(icon, count, name, sub, extraStyle){
    var cid=_catId(name), ga=(window.tmGemImg&&window.tmGemImg(cid?{id:cid,name:name}:{name:name},34))||icon;
    return '<div class="tm-slot" title="'+_esc(name)+'" style="'+(extraStyle||'')+'"><div class="tm-slot-ic">'+ga+'</div>'+(count!=null?'<div class="tm-slot-n">'+count+'</div>':'')+'<div class="tm-slot-name">'+_esc(name)+'</div>'+(sub?'<div class="tm-slot-sub">'+sub+'</div>':'')+'</div>';
  }
  function _ensureShopCss(){
    if(document.getElementById('tm-shop-css')) return;
    var st=document.createElement('style'); st.id='tm-shop-css';
    st.textContent='.tm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:8px;margin:6px 0 12px;}'
      +'.tm-slot{position:relative;aspect-ratio:1/1;background:linear-gradient(160deg,#2a231b,#17130f);border:1px solid rgba(255,216,107,.28);border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:inset 0 0 10px rgba(0,0,0,.6);overflow:hidden;}'
      +'.tm-slot.empty{background:rgba(255,255,255,.03);border-style:dashed;border-color:rgba(255,255,255,.12);}'
      +'.tm-slot-ic{font-size:26px;line-height:1;margin-top:-6px;}.tm-slot-n{position:absolute;right:5px;top:4px;font:800 12px system-ui;color:#fff;background:rgba(0,0,0,.55);border-radius:8px;padding:0 5px;}'
      +'.tm-slot-name{position:absolute;left:3px;right:3px;bottom:16px;font-size:10px;color:#e9dcc0;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}'
      +'.tm-slot-sub{position:absolute;left:0;right:0;bottom:3px;font-size:10px;color:#ffd86b;text-align:center;}'
      +'.tm-sec{font:800 12px system-ui;color:#ffd86b;letter-spacing:.06em;text-transform:uppercase;margin:10px 0 2px;text-align:center;}'
      +'.tm-tabs{display:flex;gap:6px;margin:0 0 10px;}.tm-tab{flex:1;padding:9px;border-radius:10px;border:1px solid rgba(255,216,107,.35);background:#1b1712;color:#e9dcc0;font-weight:800;cursor:pointer;}.tm-tab.on{background:#c8a84b;color:#1a1200;}'
      +'.tm-row{display:flex;align-items:center;gap:10px;padding:8px;border-radius:10px;background:#16130f;margin:6px 0;}.tm-row .tm-slot{width:56px;flex:0 0 56px;}.tm-row .tm-slot-name{display:none;}'
      +'.tm-row-mid{flex:1;min-width:0;}.tm-row-t{font-weight:800;color:#f3e6c6;font-size:13px;}.tm-row-s{font-size:11px;color:#9a8f7a;}'
      +'.tm-mini{border:0;border-radius:8px;padding:7px 9px;font-weight:800;font-size:12px;cursor:pointer;margin-left:4px;background:#2b3350;color:#fff;}.tm-mini.go{background:#2f9e5a;}.tm-mini.gold{background:#8a6a14;}.tm-mini:disabled{opacity:.4;cursor:default;}'
      +'.tm-chips{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:8px;}.tm-chip{background:#1b1712;border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:4px 9px;font-size:11px;color:#cbbd9c;}'
      +'.tm-cap{height:8px;background:#2a2320;border-radius:6px;overflow:hidden;margin:4px auto 0;max-width:320px;}.tm-cap>div{height:100%;background:linear-gradient(90deg,#c9a24a,#ffd86b);}';
    document.head.appendChild(st);
  }
  function _renderInventory(b){
    _ensureShopCss();
    var cap=S.backpackCap||15, used=S.invCount||0, h='';
    h+='<div style="text-align:center;color:#cbbd9c;font-size:12px;">'+used+' / '+cap+' items carried</div><div class="tm-cap"><div style="width:'+Math.min(100,used/cap*100)+'%"></div></div>';
    var ids=Object.keys(S.inventory).filter(function(k){ return (S.inventory[k]||0)>0; });
    h+='<div class="tm-sec">Backpack</div><div class="tm-grid">';
    ids.forEach(function(k){ var c=CATALOG[k]; h+=_slot(c?c.emoji:'📦', S.inventory[k], c?c.name:k, '⚡'+((c?c.value:1)*S.inventory[k])); });
    var empties=Math.max(0, Math.min(24, cap-used) - 0); for(var i=0;i<Math.max(0, Math.min(empties, 12));i++) h+='<div class="tm-slot empty"></div>';
    h+='</div>';
    var jw=ids.filter(function(k){ return k.indexOf('jewel_')===0; });
    if(jw.length) h+='<div class="tm-sec">💍 Jewelry in your backpack</div>'+jw.map(function(k){ return _jewelDetailsHtml(k, S.inventory[k]); }).join('');
    var mats=[];
    Object.keys(S.bars||{}).forEach(function(k){ if(S.bars[k]>0){ var c=CATALOG[k]; mats.push(_slot('🧱',S.bars[k],(c?c.name:k)+' bar','⚡'+(Math.round((c?c.value:1)*_barMult(k)*10)/10)+' ea')); } });
    if(S.steelBars) mats.push(_slot('🛤️',S.steelBars,'Steel bar'));
    if(S.washedCount) mats.push(_slot('🧺',S.washedCount,'Washed Au/Ag'));
    if(S.wood) mats.push(_slot('🪵',S.wood,'Wood plank'));
    if(S.clay) mats.push(_slot('🟤',S.clay,'Clay'));
    if(S.oil) mats.push(_slot('🛢️',(+S.oil).toFixed(1),'Lamp oil'));
    if(S.fuel) mats.push(_slot('⛽',(+S.fuel).toFixed(1),'Fuel'));
    if(S.seeds) mats.push(_slot('🌱',S.seeds,'Saplings'));
    if(mats.length) h+='<div class="tm-sec">Materials</div><div class="tm-grid">'+mats.join('')+'</div>';
    h+='<div class="tm-chips"><span class="tm-chip">🌟 Level '+S.level+' · ×'+levelMult().toFixed(2)+' pay</span><span class="tm-chip">⛏️ Sand pit '+(S.reserve||0).toLocaleString()+' left</span><span class="tm-chip">⛰️ Rock mine '+(S.rockReserve||0).toLocaleString()+' left</span><span class="tm-chip">💎 Crystal mine '+(S.gemReserve||0).toLocaleString()+' left'+(isMemberInMine()?'':' (members only)')+'</span><span class="tm-chip">🏥 Health '+_mineHealth()+'%</span></div>';
    b.insertAdjacentHTML('beforeend', h);
  }
  function _shopTabs(active){
    _ensureShopCss();
    var d=document.createElement('div'); d.className='tm-tabs';
    [['sell','💰 Sell'],['buy','🛒 Buy']].forEach(function(t){ var x=document.createElement('button'); x.className='tm-tab'+(t[0]===active?' on':''); x.textContent=t[1]; x.onclick=function(){ openBuilding(t[0]==='buy'?'merchantbuy':'sellscreen'); }; d.appendChild(x); });
    return d;
  }
  function _rowEl(icon, count, title, sub){
    var r=document.createElement('div'); r.className='tm-row';
    r.innerHTML=_slot(icon, count, title)+'<div class="tm-row-mid"><div class="tm-row-t">'+_esc(title)+'</div><div class="tm-row-s">'+sub+'</div></div>';
    return r;
  }
  function _mini(r, txt, cls, fn, disabled){ var x=document.createElement('button'); x.className='tm-mini '+(cls||''); x.textContent=txt; x.disabled=!!disabled; x.onclick=fn; r.appendChild(x); return x; }
  function _renderSellTab(b){
    var lm=levelMult();
    var raw=Object.keys(S.inventory).filter(function(id){ return (S.inventory[id]||0)>0 && CATALOG[id] && id.indexOf('cut_')!==0 && id.indexOf('jewel_')!==0; });
    var bars=Object.keys(S.bars||{}).filter(function(k){ return S.bars[k]>0; });
    if(!raw.length && !bars.length && !S.wood){ b.insertAdjacentHTML('beforeend','<div style="text-align:center;color:#aab;padding:16px;">Nothing to sell right now — dig some ore or chop some trees!</div>'); return; }
    var est=raw.reduce(function(s,id){ return s+CATALOG[id].value*S.inventory[id]*0.92*lm; },0)+bars.reduce(function(s,k){ return s+(CATALOG[k]?CATALOG[k].value:1)*_barMult(k)*S.bars[k]*0.92*lm; },0)+(S.wood||0)*WOOD_VALUE*lm;
    var q=document.createElement('button'); q.textContent='⚡ Quick sell everything → ⚡~'+Math.round(est); q.style.cssText='display:block;width:100%;padding:12px;border:0;border-radius:10px;background:#2f9e5a;color:#fff;font-weight:800;font-size:14px;cursor:pointer;margin-bottom:6px;';
    q.onclick=quickSellAll; b.appendChild(q);
    var sh=document.createElement('button'); sh.textContent='📦 Ship everything to the Market Vault (trade with players)'; sh.style.cssText='display:block;width:100%;padding:9px;border:1px solid rgba(120,170,255,.4);border-radius:10px;background:#16233a;color:#9cc8ff;font-weight:700;font-size:12px;cursor:pointer;margin-bottom:8px;';
    sh.onclick=function(){ shipToMarket(); }; b.appendChild(sh);
    raw.forEach(function(id){ var c=CATALOG[id], n=S.inventory[id], unit=c.value*0.92*lm;
      var r=_rowEl(c.emoji, n, c.name, '≈⚡'+unit.toFixed(2)+' each · '+n+' in pack');
      _mini(r,'Sell 1','',function(){ var o={}; o[id]=1; _sellInventoryFiltered(function(x){return x===id;}, c.name, 0.5, null, o); });
      _mini(r,'Sell all','go',function(){ _sellInventoryFiltered(function(x){return x===id;}, c.name, 0.5); });
      _mini(r,'📦 Ship…','',function(){ var k=_askQty('Ship how many '+c.name+' to the Market Vault?', n); if(k){ var o={}; o[id]=k; shipToMarket(o); } });
      b.appendChild(r); });
    bars.forEach(function(k){ var c=CATALOG[k], n=S.bars[k], unit=(c?c.value:1)*_barMult(k)*0.92*lm;
      var r=_rowEl('🧱', n, (c?c.name:k)+' bar', '≈⚡'+unit.toFixed(2)+' each');
      _mini(r,'Sell 1','',function(){ sellBars(k,1); }); _mini(r,'Sell all','go',function(){ sellBars(k); }); b.appendChild(r); });
    if(S.wood){ var rw=_rowEl('🪵', S.wood, 'Wood plank', '⚡'+(WOOD_VALUE*lm).toFixed(2)+' each');
      _mini(rw,'Sell 1','',function(){ sellWood(1); }); _mini(rw,'Sell all','go',function(){ sellWood(S.wood); }); b.appendChild(rw); }
    b.insertAdjacentHTML('beforeend','<div style="font-size:11px;color:#8a8;text-align:center;margin-top:6px;">Prices include the 8% assay fee and your level bonus; the final amount follows the live Energy economy.</div>');
  }
  function quickSellAll(){
    if(S.wood) sellWood(S.wood);
    var hasRaw=Object.keys(S.inventory).some(function(id){ return (S.inventory[id]||0)>0 && CATALOG[id]; });
    var thenBars=function(){ if(S.barsCount>0) sellBars(); else openBuilding('sellscreen'); };
    if(hasRaw) _sellInventoryFiltered(function(id){ return !!CATALOG[id]; }, 'items', 0.5, thenBars); else thenBars();
  }
  function _merchantPrices(){
    var api=global.cfgGame&&global.cfgGame._api; if(!api) return Promise.reject(new Error('Sign in to trade'));
    if(S._mprices && Date.now()-S._mprices.at<60000) return Promise.resolve(S._mprices.d);
    return api.get('/merchant/prices').then(function(d){ S._mprices={at:Date.now(), d:d}; return d; });
  }
  function _renderBuyTab(b){
    S._buyCur=S._buyCur||'tm'; S._buyQty=S._buyQty||1;
    var head=document.createElement('div'); head.style.cssText='display:flex;gap:6px;align-items:center;justify-content:center;flex-wrap:wrap;margin-bottom:6px;';
    head.innerHTML='<span style="font-size:12px;color:#cbbd9c;">Pay with</span>';
    [['tm','⚡ Energy'],['gold','💰 Gold']].forEach(function(c){ _mini(head,c[1],S._buyCur===c[0]?'go':'',function(){ S._buyCur=c[0]; openBuilding('merchantbuy'); }); });
    head.insertAdjacentHTML('beforeend','<span style="font-size:12px;color:#cbbd9c;margin-left:8px;">Qty</span>');
    [1,5,10].forEach(function(q){ _mini(head,'×'+q,S._buyQty===q?'go':'',function(){ S._buyQty=q; openBuilding('merchantbuy'); }); });
    b.appendChild(head);
    b.insertAdjacentHTML('beforeend','<div style="font-size:11px;color:#c9a46a;text-align:center;margin:2px 0 8px;">Need it now? The merchant keeps ore, bars and timber in stock — at a premium over market value and over what he pays you. 📈 Prices follow supply &amp; demand: every unit anyone buys raises it, and it eases back as demand fades. Past 25 a day each extra unit costs more than the last. Everything here can also be mined, smelted or chopped yourself.</div>');
    var list=document.createElement('div'); list.innerHTML='<div style="text-align:center;color:#aab;padding:12px;">Loading the merchant\'s prices…</div>'; b.appendChild(list);
    _merchantPrices().then(function(d){
      if(!S||S.el.panelBody!==b) return; list.innerHTML='';
      var have=S._buyCur==='gold'?playerGold():playerEnergy();
      (d.items||[]).forEach(function(it){
        var unit=S._buyCur==='gold'?it.priceGold:it.priceTm, cost=S._buyCur==='gold'?unit*S._buyQty:Math.round(unit*S._buyQty*100)/100;
        var r=_rowEl(it.kind==='bar'?_barIc(it.id):(it.kind==='wood'?'🪵':((CATALOG[it.id]&&CATALOG[it.id].emoji)||it.icon)), null, it.kind==='bar'?'Bar: '+_barName(it.id):it.name,
          (S._buyCur==='gold'?'💰'+unit:'⚡'+unit.toFixed(2))+' each'+(it.demandMult>1.005?' · 📈 demand +'+Math.round((it.demandMult-1)*100)+'%':'')+' · market ≈⚡'+it.fairTm.toFixed(2)+' · merchant pays ≈⚡'+it.sellsForTm.toFixed(2));
        _mini(r,'Buy ×'+S._buyQty+' · '+(S._buyCur==='gold'?'💰'+cost:'⚡'+cost.toFixed(2)), S._buyCur==='gold'?'gold':'go', function(){ merchantBuy(it, S._buyQty, S._buyCur); }, cost>have+1e-9);
        list.appendChild(r);
      });
    }).catch(function(e){ if(list) list.innerHTML='<div style="text-align:center;color:#f99;padding:12px;">'+_esc(e&&e.message||'The merchant is closed right now — try again shortly.')+'</div>'; });
  }
  function merchantBuy(it, qty, cur, rushOk, expect){
    if(S._buying){ S.hud.msg('⏳ Purchase in progress…'); return; }
    if(it.kind==='ore' && (S.invCount||0)+qty>(S.backpackCap||15)){ S.hud.msg('🎒 Not enough room in your backpack for '+qty+' more — sell or ship something first.'); return; }
    var api=global.cfgGame&&global.cfgGame._api, uid=S.plot&&S.plot.player&&S.plot.player.userId;
    if(!api||!uid){ S.hud.msg('Sign in to trade with the merchant'); return; }
    S._buying=true;
    // settle camp earnings first so the server sees your full balance
    (cur==='tm'?_settleCamp():Promise.resolve()).then(function(){ return api.post('/merchant/buy',{userId:uid,itemId:it.id,qty:qty,currency:cur,plotId:(S&&S.profile&&S.profile.plotId)||null,rush:!!rushOk,expectGold:expect?expect.gold:undefined,expectTm:expect?expect.tm:undefined}); })
    .then(function(r){
      if(!r||!r.ok) throw new Error((r&&r.error)||'Purchase failed');
      var lp=_livePlayer(); if(lp){ if(cur==='gold'&&isFinite(r.gold)) lp.gold=Number(r.gold); if(cur==='tm'&&isFinite(r.tm)) lp.arayaEnergyBalance=Number(r.tm); }
      if(it.kind==='wood') S.wood=(S.wood||0)+qty;
      else if(it.kind==='bar'){ var base=it.id.replace(/^bar_/,''); S.bars[base]=(S.bars[base]||0)+qty; S.barsCount=countMap(S.bars); }
      else { S.inventory[it.id]=(S.inventory[it.id]||0)+qty; S.invCount=countMap(S.inventory); }
      persist(); S.hud.refresh();
      var lp2=_livePlayer(); if(lp2){ if(isFinite(r.gold)) lp2.gold=Number(r.gold); if(isFinite(r.tm)) lp2.arayaEnergyBalance=Number(r.tm); } S.hud.refresh();
      var C=r.charged||{gold:cur==='gold'?r.cost:0,tm:cur==='tm'?r.cost:0};
      S.hud.msg('🛒 Bought '+(r.qty||qty)+'× '+it.name+' — paid '+[C.gold?'💰'+Number(C.gold).toLocaleString()+' gold':'',C.tm?'⚡'+Number(C.tm).toFixed(2)+' Energy':''].filter(Boolean).join(' + ')+(r.rush?(' · 🚚 rush '+(r.rush.fromMarket+r.rush.rushedIn)+' ('+(r.rush.fromMarket?r.rush.fromMarket+' from Market, ':'')+r.rush.rushedIn+' shipped): 💰'+Number(r.rush.gold).toLocaleString()+' + ⚡'+r.rush.feeTm+' fee'):''));
      openBuilding('merchantbuy');
    }).catch(function(e){
      // (2026-10-20) past this plot's 25 a day: offer a rush order (market listings first, then a rising per-unit price + an Energy shipping fee)
      if(e && e.rushQuote && !rushOk){ var Q=e.rushQuote; if(S) S._buying=false;
        if(confirm('🚚 Rush order — '+qty+'× '+it.name+'\n\n'+(e.message||'')+'\n\n'+(Q.lines?Q.lines.join('\n'):Q.note)+'\n\nYou will be charged exactly this. Place the order?')) merchantBuy(it, qty, cur, true, {gold:Q.payGold, tm:Q.payTm});
        return; }
      S.hud.msg('❌ '+((e&&e.message)||'Purchase failed')); }).then(function(){ if(S) S._buying=false; });
  }
  // panels sit above the joystick & action buttons (which hide while a panel is open)
  function _panelShown(){ if(S&&S.overlay) S.overlay.classList.add('tm-panel-open'); }
  function closePanel(){ if(S&&S.overlay) S.overlay.classList.remove('tm-panel-open'); S.el.panel.style.display='none'; S._workerPanel=null; }
  /* ── Bank vault: see everything stored, move single items or stacks between vault and backpack ── */
  function _vaultMeta(k){ if(k.indexOf('bar_')===0){ var base=k.slice(4), c=CATALOG[base]; return { icon:_barIc(k), name:_barName(k)+' bar', val:(c?c.value:1)*_barMult(base) }; }
    if(k==='steel') return { icon:'🛤️', name:'Steel bar', val:6 }; var c2=CATALOG[k]; return { icon:c2?c2.emoji:'📦', name:c2?c2.name:k, val:c2?c2.value:1 }; }
  function _vaultMove(dir, k, n){
    S.vault=S.vault||{};
    if(dir==='in'){
      var have = k.indexOf('bar_')===0 ? (S.bars[k.slice(4)]||0) : k==='steel' ? (S.steelBars||0) : (S.inventory[k]||0);
      var m=Math.min(n,have); if(m<=0) return;
      if(k.indexOf('bar_')===0){ var b0=k.slice(4); S.bars[b0]-=m; if(!S.bars[b0]) delete S.bars[b0]; S.barsCount=countMap(S.bars); }
      else if(k==='steel'){ S.steelBars-=m; }
      else { S.inventory[k]-=m; if(!S.inventory[k]) delete S.inventory[k]; S.invCount=Math.max(0,S.invCount-m); }
      S.vault[k]=(S.vault[k]||0)+m;
      S.hud.msg('🏦 Deposited '+m+' × '+_vaultMeta(k).name);
    } else {
      var inV=S.vault[k]||0, m2=Math.min(n,inV); if(m2<=0) return;
      if(k.indexOf('bar_')===0){ var b1=k.slice(4); S.bars[b1]=(S.bars[b1]||0)+m2; S.barsCount=countMap(S.bars); }
      else if(k==='steel'){ S.steelBars=(S.steelBars||0)+m2; }
      else { var free=Math.max(0,(S.backpackCap||15)-(S.invCount||0)); m2=Math.min(m2,free); if(m2<=0){ S.hud.msg('🎒 Backpack is full — sell or store something first'); return; } S.inventory[k]=(S.inventory[k]||0)+m2; S.invCount+=m2; }
      S.vault[k]=inV-m2; if(!S.vault[k]) delete S.vault[k];
      S.hud.msg('🎒 Took '+m2+' × '+_vaultMeta(k).name);
    }
    persist(); S.hud.refresh(); openBuilding('bank');
  }
  function _renderVault(b){
    _ensureShopCss();
    S.vault=S.vault||{};
    var carried=[];
    Object.keys(S.inventory||{}).forEach(function(k){ if(S.inventory[k]>0) carried.push([k,S.inventory[k]]); });
    Object.keys(S.bars||{}).forEach(function(k){ if(S.bars[k]>0) carried.push(['bar_'+k,S.bars[k]]); });
    if(S.steelBars) carried.push(['steel',S.steelBars]);
    var stored=Object.keys(S.vault).filter(function(k){ return S.vault[k]>0; }).map(function(k){ return [k,S.vault[k]]; });
    var vTotal=stored.reduce(function(t,x){ return t+x[1]; },0), vVal=stored.reduce(function(t,x){ return t+x[1]*_vaultMeta(x[0]).val; },0);
    var head=document.createElement('div');
    head.innerHTML='<div class="tm-sec">🏦 Vault — '+vTotal+' items · ~⚡'+Math.round(vVal).toLocaleString()+'</div><div style="text-align:center;font-size:11px;color:#9a8f7a;">Tap ⬆ to take items into your backpack, ⬇ to store them. The vault has no size limit and is kept with this claim.</div>';
    b.appendChild(head);
    function list(rows, dir){
      if(!rows.length){ var e=document.createElement('div'); e.style.cssText='text-align:center;color:#777;font-size:12px;padding:8px;'; e.textContent=dir==='out'?'The vault is empty.':'Nothing in your backpack to store.'; b.appendChild(e); return; }
      rows.sort(function(a,c){ return _vaultMeta(c[0]).val*c[1]-_vaultMeta(a[0]).val*a[1]; }).forEach(function(x){ var m=_vaultMeta(x[0]);
        var r=_rowEl(m.icon, x[1], m.name, '⚡'+m.val+' each · '+x[1]+(dir==='out'?' in vault':' carried'));
        if(dir==='out'){ _mini(r,'⬆ 1','',function(){ _vaultMove('out',x[0],1); }); if(x[1]>1) _mini(r,'⬆ All','go',function(){ _vaultMove('out',x[0],x[1]); });
          _mini(r,'📦 Ship…','',function(){ var n=_askQty('Ship how many '+m.name+' to the Market Vault?', x[1]); if(n){ var o1={}; o1[x[0]]=n; shipVaultToMarket(o1); } }); }
        else { _mini(r,'⬇ 1','',function(){ _vaultMove('in',x[0],1); }); if(x[1]>1) _mini(r,'⬇ All','gold',function(){ _vaultMove('in',x[0],x[1]); }); }
        b.appendChild(r); if(String(x[0]).indexOf('jewel_')===0){ var jd=_jewelDetailsEl(x[0], x[1]); if(jd) b.appendChild(jd); } });
    }
    if(stored.length){ var shv=document.createElement('button'); shv.textContent='📦 Ship the whole vault to the Market Vault (sell & trade on the 2D map)'; shv.style.cssText='display:block;width:100%;padding:9px;margin:2px 0 8px;border:1px solid rgba(120,170,255,.4);border-radius:10px;background:#16233a;color:#9cc8ff;font-weight:700;font-size:12px;cursor:pointer;';
      shv.onclick=function(){ var all={}; stored.forEach(function(x){ all[x[0]]=x[1]; }); shipVaultToMarket(all); }; b.appendChild(shv); }
    list(stored,'out');
    // (Ryan 2026-10-20) bring things from the Market Vault (bought from other players, other camps…) into THIS camp's bank
    var imp=document.createElement('div'); imp.innerHTML='<div class="tm-sec">📥 Import from your Market Vault</div><div id="tm-imp" style="font-size:12px;color:#aab;text-align:center;padding:6px">Checking your Market Vault…</div>'; b.appendChild(imp);
    _loadImportList(imp.querySelector('#tm-imp'));
    var h2=document.createElement('div'); h2.innerHTML='<div class="tm-sec">🎒 Backpack &amp; bars</div>'; b.appendChild(h2);
    list(carried,'in');
    var bar=document.createElement('div'); bar.style.cssText='display:flex;gap:6px;margin-top:6px;';
    var a1=document.createElement('button'); a1.className='tm-mini gold'; a1.style.flex='1'; a1.textContent='⬇ Store all ore'; a1.onclick=function(){ Object.keys(S.inventory).forEach(function(k){ S.vault[k]=(S.vault[k]||0)+S.inventory[k]; }); S.inventory={}; S.invCount=0; persist(); S.hud.refresh(); openBuilding('bank'); };
    var a2=document.createElement('button'); a2.className='tm-mini go'; a2.style.flex='1'; a2.textContent='⬆ Fill backpack'; a2.onclick=function(){ var free=S.backpackCap-S.invCount; Object.keys(S.vault).forEach(function(k){ if(free<=0||k.indexOf('bar_')===0||k==='steel')return; var m=Math.min(S.vault[k],free); S.inventory[k]=(S.inventory[k]||0)+m; S.vault[k]-=m; free-=m; S.invCount+=m; if(!S.vault[k])delete S.vault[k]; }); persist(); S.hud.refresh(); openBuilding('bank'); };
    bar.appendChild(a1); bar.appendChild(a2); b.appendChild(bar);
  }

  function openBuilding(kind){
    var b=S.el.panelBody, title=S.el.panelTitle;
    // re-opening the same panel (after + / − etc.) keeps your place instead of jumping back to the top
    if(S._panelKind===kind && S.el.panel && S.el.panel.style.display!=='none'){ var sy1=b.scrollTop, sy2=S.el.panel.scrollTop; setTimeout(function(){ try{ b.scrollTop=sy1; S.el.panel.scrollTop=sy2; }catch(_){} },0); }
    S._panelKind=kind; b.innerHTML='';
    function btn(txt,fn){ var x=document.createElement('button'); x.textContent=txt; x.style.cssText='display:block;width:100%;margin:6px 0;padding:11px;border:0;border-radius:10px;background:#2b3350;color:#fff;font-weight:700;cursor:pointer;'; x.onclick=function(){ x.disabled=true; x.style.opacity='0.5'; fn(); }; b.appendChild(x); return x; }
    function note(t){ var d=document.createElement('div'); d.style.cssText='color:#aab;font-size:12px;margin:4px 0 8px;'; d.innerHTML=t; b.appendChild(d); }
    if(kind==='merchant'){ title.textContent='💰 Merchant'; note('Sell your resources for Energy. Buy back your strength — Energy is the lifeblood of this camp.');
      btn('💰 Resources — Buy / Sell →', function(){ openBuilding('sellscreen'); });
      btn('💪 Full rest → ⚡'+EP(10),buyStamina); }
    else if(kind==='cavebuyer'){ title.textContent='💀 Ore Buyer'; note('The skeletal buyer has haunted these tunnels for a century — he pays live market prices so you never have to hike back to camp mid-dig.');
      btn('💰 Resources — Buy / Sell →', function(){ openBuilding('sellscreen'); });
      btn('💪 Full rest → ⚡'+EP(10),buyStamina); }
    else if(kind==='caveenergy'){ title.textContent='⚡ Energy Brazier'; note('A raw Energy vein burns cold and blue. Draw from it to refill your Energy reserves — the deeper economy runs on it.');
      btn('⚡ Buy ARAYA Energy (⚡)',buyEnergy);
      btn('💪 Full rest → ⚡'+EP(10),buyStamina); }
    else if(kind==='sellscreen'||kind==='merchantbuy'){
      var tab=kind==='merchantbuy'?'buy':'sell';
      title.textContent='💰 Merchant';
      b.appendChild(_shopTabs(tab));
      if(tab==='sell') _renderSellTab(b); else _renderBuyTab(b);
    }
    else if(kind==='store'){ title.textContent='🛒 General Store'; note('Spend Energy on upgrades — just like the frontier outfitters.');
      Object.keys(UPGRADES).forEach(function(k){ var u=UPGRADES[k],t=S.upgrades[k]||1; btn(u.label+' · tier '+t+'/'+u.max+(t>=u.max?' (MAX)':' → ⚡'+EP(u.cost(t)))+'  — '+u.desc, function(){buyUpgrade(k);}); });
      btn('🌱 Plant a tree sapling → ⚡'+EP(15)+' — water at the well to grow faster', buySeed);
      if(!S.lantern) btn('🕯️ Lantern → ⚡'+EP(80)+' — see in the deep dark', buyLantern);
      else btn('🛢️ Lamp oil ×5 → ⚡25 — oil left: '+S.oil.toFixed(1), buyOil); }
    else if(kind==='bank'){ title.textContent='🏦 Bank'; note('The vault stores ore safely (does not count against your backpack). Sell your cut gems and jewelry here for top prices.');
      // ── Live ARAYA Energy (⚡) balance ──────────────────────────────────────────
      (function(){
        var bal = playerEnergy();
        var idlePerMin = mineRatePerMin();
        var totalEarned = S.earnedTotal || 0;
        var wagesPaid = (S.workers||0) * 0.05;
        note('⚡ Current ARAYA Energy (⚡): <strong>'+Math.floor(bal).toLocaleString()+'</strong><br/>Idle income: '+_mNet(idlePerMin,'⚡'+Math.abs(idlePerMin).toFixed(2)+'/min')+'<br/>Total earned this session: '+_mIn('⚡'+Math.round(totalEarned).toLocaleString())+'<br/>Active workers: '+(S.workers||0)+' (wages '+_mOut('⚡'+wagesPaid.toFixed(2)+'/min')+')');
        note('Worker earnings are automatically deposited here. Sell ore & gems to grow your balance, then convert to 💰 Gold on the 2D map to buy more plots.');
      })();
      (function(){
        var jewInv=Object.keys(S.inventory).filter(function(k){ return k.indexOf('jewel_')===0 && S.inventory[k]>0; }), jewVault=Object.keys(S.vault||{}).filter(function(k){ return k.indexOf('jewel_')===0 && S.vault[k]>0; });
        if(jewInv.length||jewVault.length) note('<b style="color:#ffd86b">💍 Your jewelry — tap a piece for its full breakdown</b>'+jewInv.map(function(k){ return _jewelDetailsHtml(k, S.inventory[k]); }).join('')+(jewVault.length?'<div style="color:#998;font-size:11px;margin-top:4px">In the bank vault:</div>'+jewVault.map(function(k){ return _jewelDetailsHtml(k, S.vault[k]); }).join(''):'')+(jewVault.length&&!jewInv.length?'<div style="color:#998;font-size:11px">Take vault pieces into your backpack (⬆ below) to sell them here.</div>':''));
        var cutLines=Object.keys(S.inventory).filter(function(k){return k.indexOf('cut_')===0;}).map(function(k){ var c4=CATALOG[k]; return (c4?_gi(k)+' '+c4.name:k)+' × '+S.inventory[k]+' — ⚡'+((c4?c4.value:1)*S.inventory[k]); });
        if(cutLines.length) note(cutLines.join('<br/>'));
        btn('💎 Sell cut gems & jewelry', sellCutGemsAndJewelry);
      })();
      _renderVault(b); }
    else if(kind==='furnace'){ title.textContent='🔥 Furnace'; if(!S.furnaceBuilt){ note('Build a furnace with 5 🟤 clay, then smelt ore (1 🪵 wood per bar). Gold/silver ore must be washed at the sluice first.'); btn('Build furnace (5 clay — have '+_clayHave()+')',buildFurnace); } else { var maxF2=furnaceLimit();
        note('🔥 Furnaces: '+S.furnaces+'/'+maxF2+' (max 3: 2nd at level 5, 3rd at level 10) · '+FURNACE_BATCH+' bars per furnace per batch (each furnace runs its own) · 20s per bar · Wood: '+S.wood+' · Washed Au/Ag: '+S.washedCount+' · Steel bars: '+(S.steelBars||0)+' · Fuel: '+(S.fuel||0).toFixed(1));
        var waiting=_furnaceOutCount();
        if(waiting) btn('🧱 Collect '+waiting+' bar'+(waiting>1?'s':'')+' from the table',collectFurnaceBars);
        var SJ=_sj(), freeF=0; SJ.forEach(function(j,i){ if(j) note('⏳ Furnace '+(i+1)+': smelting '+j.count+' bar'+(j.count>1?'s':'')+' — ready in '+Math.max(0,Math.ceil((j.readyAt-Date.now())/1000))+'s'); else { freeF++; note('✅ Furnace '+(i+1)+': free'); } });
        if(freeF) btn('🔥 Smelt ore → bars in '+freeF+' free furnace'+(freeF>1?'s':'')+' (up to '+(freeF*FURNACE_BATCH)+')',function(){ smeltAll(); });
        note('Finished bars stack on the table beside the furnace — tap them to collect.');
        note('🧱 Bars collected: '+S.barsCount+' (in your materials — store them in the 🏦 bank vault, or use them to build).');
        if(S.furnaces<maxF2) btn('🧱 Build another furnace (5 clay — have '+_clayHave()+')',buildFurnace); else if(S.furnaces<FURNACE_MAX) note('🔒 Next furnace unlocks at level '+(S.furnaces<2?5:10)+'.');
        btn('⛽ Refine fuel (2 oil + 1 wood → 3 fuel)',refineFuel); } }
    else if(kind==='train'){ title.textContent='🚂 Train Conductor';
      var f2=function(v){ return v>=10?v.toFixed(1):v>=1?v.toFixed(2):v.toFixed(3); }, x2=function(v){ return '×'+v.toFixed(2); };
      var sec=function(t){ var d=document.createElement('div'); d.style.cssText='color:#ffd86b;font-weight:800;font-size:13px;margin:12px 0 2px;border-top:1px solid rgba(255,255,255,.08);padding-top:8px;'; d.textContent=t; b.appendChild(d); };
      var pair=function(l1,f1,l2,f2b){ var r=document.createElement('div'); r.style.cssText='display:flex;gap:6px;'; [[l1,f1],[l2,f2b]].forEach(function(q){ var x=document.createElement('button'); x.textContent=q[0]; x.style.cssText='flex:1;margin:4px 0;padding:9px;border:0;border-radius:10px;background:#2b3350;color:#fff;font-weight:700;cursor:pointer;'; x.onclick=q[1]; r.appendChild(x); }); b.appendChild(r); };
      var jm=S.workerJobs.mine||0, jj=S.workerJobs.jeweler||0, jd=S.workerJobs.drill||0, un=unassignedWorkers(), mm2=marketMult();
      var tier=crewTier(), ml=skillLv('mine'), jl=skillLv('jeweler'), pm=perMinerPerMin(), pj=perJewelerPerMin(), taper=reserveTaper(), condF=_mineHealth()/100;
      var gross=mineGrossRatePerMin(), wages=(S.workers||0)*CREW.WAGE, net=mineRatePerMin();
      // ── the crew
      sec('👷 Your crew');
      note('Workers: <b>'+S.workers+'</b> / '+workerCap()+' beds (max '+CREW.MAX_WORKERS+' per camp) · ⛏️ Miners <b>'+jm+'</b> · 💍 Jewelers <b>'+jj+'</b> · 🛠️ Drill crew <b>'+jd+'</b> · 💤 Unassigned <b>'+un+'</b>'
        +'<br/>Every worker is paid <b>⚡'+CREW.WAGE+'/min</b> (⚡'+(CREW.WAGE*60).toFixed(0)+'/hour) whatever their job, so give each one a job. Unassigned workers earn nothing.');
      note('<table style="width:100%;font-size:12px;border-collapse:collapse;color:#ccd">'
        +'<tr style="color:#889"><td>Job</td><td style="text-align:right">Each earns</td><td style="text-align:right">× crew</td><td style="text-align:right">Total /min</td></tr>'
        +'<tr><td>⛏️ Miner <span style="color:'+C_IN+'">(in)</span></td><td style="text-align:right">'+_mIn('⚡'+f2(pm)+'/min')+'</td><td style="text-align:right">'+jm+'</td><td style="text-align:right">'+_mIn('⚡'+f2(pm*Math.min(jm,CREW.MAX_WORKERS)))+'</td></tr>'
        +'<tr><td>💍 Jeweler <span style="color:'+C_IN+'">(in)</span></td><td style="text-align:right">'+_mIn('⚡'+f2(pj)+'/min')+'</td><td style="text-align:right">'+jj+'</td><td style="text-align:right">'+_mIn('⚡'+f2(pj*Math.min(jj,CREW.MAX_JEWELERS_PAID)))+'</td></tr>'
        +'<tr><td>🧾 Wages <span style="color:'+C_OUT+'">(out)</span></td><td style="text-align:right">'+_mOut('⚡'+CREW.WAGE+'/min')+'</td><td style="text-align:right">'+S.workers+'</td><td style="text-align:right">'+_mOut('⚡'+f2(wages))+'</td></tr>'
        +'<tr style="border-top:1px solid rgba(255,255,255,.12);font-weight:700"><td colspan="3">Camp net (with sluice, oil rig, ground & machines)</td><td style="text-align:right">'+_mNet(net,'⚡'+f2(Math.abs(net))+'/min')+'</td></tr></table>'
        +(function(){ var lv=liveCampRatePerMin(), pf=S.idleProfile||null;
            return '<div style="margin-top:6px;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,.04)">'
              +'📈 <b>Actually banked in the last few minutes:</b> '+(lv!=null?_mNet(lv,'⚡'+f2(Math.abs(lv))+'/min'):'<span style="color:#99a">measuring… (stay a few minutes)</span>')
              +(pf&&pf.base>0?'<br>💤 <b>Paid while you\'re away</b> (your camp\'s measured rate): '+_mIn('⚡'+f2(pf.base+(pf.drill||0))+'/min'):'')
              +'<br><span style="color:#99a;font-size:11px">Boosts in the rates above: crew training '+x2(crewMult())+' · miner skill '+x2(minerSkillMult())+' · jeweler skill '+x2(jewelerSkillMult())+' · worker jewelry '+x2(jewelMult())+' · ground left '+x2(reserveTaper())+(condF<1?' · machine condition '+x2(condF)+' (machines only)':'')+' · Energy market '+x2(mm2)+'</span></div>'; })()
        +'<div style="margin-top:4px">≈ '+_mNet(net,'⚡'+f2(Math.abs(net*60)))+'/hour · '+_mNet(net,'⚡'+f2(Math.abs(net*1440)))+'/day while you play. <span style="color:'+C_IN+'">Green = Energy coming in</span>, <span style="color:'+C_OUT+'">red = Energy going out</span>. Miner output is ×'+taper.toFixed(2)+' for how much ground is left'+(condF<1?' and ×'+condF.toFixed(2)+' for machine condition':'')+'; everything is ×'+mm2.toFixed(2)+' for the Energy market. Away from the game the camp pays up to ⚡4/min. All Energy earned counts toward your daily reward allowance.</div>');
      sec('🪨 Ore left in this camp\'s mines');
      note(_groundLeftHtml(false));
      if(_allMinesDepleted()) note('⚠️ Every mine your crew can work here is mined out'+(!isMemberInMine()&&(S.gemReserve||0)>0?' (the crystal mine still has ore, but it is members only)':'')+'. Miners crew the 🛠️ drills instead, which keep a steady base income.');
      if(S.trainJob) note('🚂 The train is out fetching a worker — back in '+_fmtDur(Math.max(0,S.trainJob.returnAt-Date.now())));
      else if(S.workers>=CREW.MAX_WORKERS) note('👷 Full crew ('+CREW.MAX_WORKERS+').');
      else { var _hc=hireCost(S.workers+1), _hb=btn('🚂 Hire worker #'+(S.workers+1)+' → ⚡'+_hc.toLocaleString()+usd(_hc)+(S.workers>=workerCap()?' (build a bunkhouse first)':' · arrives in ~'+_fmtDur(hireTrainMs(S.workers+1))),hireWorker);
        // (bug report 2026-10-19) can't afford it / no bed → the button is greyed out and can't be pressed
        var _short=_hc-playerEnergy(); if(_hb && (_short>0 || S.workers>=workerCap())){ _hb.disabled=true; _hb.style.opacity='0.45'; _hb.style.cursor='not-allowed'; if(_short>0) _hb.textContent+=' — need ⚡'+Math.ceil(_short).toLocaleString()+' more'; }
        // (JetFuel bug 2026-10-21: "33 of 40, can't buy more") — nothing caps the crew below 40; each worker just costs more than the last.
        //  Say so plainly: what this one costs, what the rest of the crew costs, and roughly how long at this camp's pace.
        if(_short>0 && S.workers<workerCap()){ var _rest=0; for(var _n=S.workers+1;_n<=CREW.MAX_WORKERS;_n++) _rest+=hireCost(_n); var _rate=0; try{ _rate=(typeof _mineRatePerMinLocal==='function'?_mineRatePerMinLocal():0); }catch(_){}
          note('💡 There is no cap below '+CREW.MAX_WORKERS+' workers — you have beds for '+workerCap()+'. Each new worker costs more than the last (the full crew is meant to take a while): worker #'+(S.workers+1)+' costs ⚡'+_hc.toLocaleString()+', and workers #'+(S.workers+1)+'–'+CREW.MAX_WORKERS+' cost ⚡'+_rest.toLocaleString()+' in total. You have ⚡'+Math.floor(playerEnergy()).toLocaleString()+'.'); } }
      if(S.houseJob) note('🔨 Bunkhouse going up — workers '+S.houseJob.builders.map(function(b){ return b+1; }).join(' & ')+' are building it (not mining) · ready in '+_fmtDur(S.houseJob.readyAt-Date.now()));
      else if(workerCap()<CREW.MAX_WORKERS){ var HC=houseCost(S.houses||0); btn('🏠 Build bunkhouse → +2 beds ('+workerCap()+' → '+Math.min(CREW.MAX_WORKERS,workerCap()+2)+') · '+HC.wood+' 🪵 + '+HC.bars+' 🧱 + 💰'+HC.gold.toLocaleString()+' + ⚡'+HC.tm+' wages · 2 workers build it for '+_fmtDur(HC.mins*60000),buildHouse); }
      note('Your first 2 workers camp by the fire. Every 2 more need a bunkhouse (10 🪵 + 2 🧱 + a small wage) — 2 of your miners/jewelers build it, and each one takes a little longer than the last. Each new worker costs a bit more than the last (the first ones are cheap) and pays for himself over a few months of mining; the train brings worker #N in N minutes (worker #5 in 5 min, never more than 40 min).');
      note('🏠 Bunkhouses here: <b>'+(S.houses||0)+'</b>. They also unlock the <b>Miners\' Bunkhouse</b> in this plot\'s <i>Develop this plot</i> panel on the map: grade I needs 1 bunkhouse in the camp, grade II needs 2, grade III needs 3.');
      sec('📋 Jobs');
      note('Tap <b style="color:#4ade80">+</b> to give an unassigned worker a job, <b style="color:#f87171">−</b> to take one off it. Unassigned workers: <b>'+un+'</b>.');
      b.appendChild(_stepper('⛏️','Miners', jm, null, 'Dig the claim for Energy · ⚡'+f2(pm)+'/min each', jm>0, un>0, function(){ assignWorkerJob('mine',-1); }, function(){ assignWorkerJob('mine',1); }));
      b.appendChild(_stepper('💍','Jewelers', jj, JEWELER_SEATS, '2 set jewelry at the table, 1 cuts at the wheel — they swap as pieces move along · ⚡'+f2(pj)+'/min each', jj>0, un>0 && jj<JEWELER_SEATS, function(){ assignWorkerJob('jeweler',-1); }, function(){ assignWorkerJob('jeweler',1); }));
      note('Miners dig the claim for Energy. Jewelers earn a smaller steady ⚡'+f2(pj)+'/min that doesn\'t run out with the ground. Up to '+CREW.BENCHES+' of them also work the benches: they cut rough into gems (facet machine / Gem Bot) and set cut gems in bars at the jewelry table, one piece about every '+_fmtMin((_jewelCutSecs()+JEWEL_SET_SECS)/jewelerSkillMult())+' (as long as you would take to cut and set it), stored in your bank vault. Up to '+CREW.MAX_JEWELERS_PAID+' jewelers count toward income.');
      sec('🛠️ Drill crews — '+jd+' hands on '+(S.drill>0?_drillTotal():0)+' drill'+(_drillTotal()===1?'':'s'));
      if(!S.drill) note('No drill yet. Build one at the 🛠️ DRILL (10 🧱 bars), then put up to '+DRILL_SEATS+' hands on each drill here.');
      else { note('Each drill has its own crew of up to '+DRILL_SEATS+'. Add a hand with <b>+</b> (uses an unassigned worker — take one off mining first if you have none). More drills: 20 🧱 bars each at the drill (up to '+DRILL_MAX+').');
        _drillCrewRows(b,function(){ openBuilding('train'); }); }
      // ── crew training
      sec('📈 Crew training — tier '+tier+' of '+CREW.MAX_TIER);
      note('Raises <b>every miner\'s</b> output. Each training adds <b>+25% of the base rate</b>, so the bonus adds up rather than compounding: '
        +[1,2,3,4,5].map(function(t){ return (t===tier?'<b style="color:#7cff9b">':'')+'tier '+t+' '+x2(crewMult(t))+(t===tier?'</b>':''); }).join(' · ')
        +'. Four trainings double a miner\'s output, and that\'s the max. It doesn\'t affect jewelers.');
      if(tier<CREW.MAX_TIER) btn('📈 Train crew to tier '+(tier+1)+' → ⚡'+EP(Math.round(CREW.TIER_COST*Math.pow(tier,1.5))).toLocaleString()+' · miners '+x2(crewMult(tier))+' → '+x2(crewMult(tier+1))+' (⚡'+f2(pm)+' → '+f2(CREW.MINER_BASE*crewMult(tier+1)*minerSkillMult())+'/min each)',trainCrew);
      else note('✅ Crew training maxed.');
      // ── skills
      sec('🛠️ Miner skill — level '+ml+' of '+CREW.MAX_SKILL);
      note('+15% of the base miner rate per level ('+x2(minerSkillMult())+' now, '+x2(minerSkillMult(CREW.MAX_SKILL))+' at level '+CREW.MAX_SKILL+'). It multiplies with crew training: a fully trained miner earns ⚡'+f2(CREW.MINER_BASE*crewMult(CREW.MAX_TIER)*minerSkillMult(CREW.MAX_SKILL))+'/min (base ⚡'+CREW.MINER_BASE+'). You need at least one miner assigned.');
      if(ml<CREW.MAX_SKILL) btn('🛠️ Train miners to level '+(ml+1)+' → ⚡'+EP(Math.round(CREW.MINER_COST*Math.pow(ml,1.5))).toLocaleString()+' · '+x2(minerSkillMult())+' → '+x2(minerSkillMult(ml+1))+' (⚡'+f2(pm)+' → '+f2(CREW.MINER_BASE*crewMult()*minerSkillMult(ml+1))+'/min each)',function(){ trainSkill('mine'); });
      else note('✅ Miner skill maxed.');
      sec('💍 Jeweler skill — level '+jl+' of '+CREW.MAX_SKILL);
      note('+20% per level ('+x2(jewelerSkillMult())+' now, '+x2(jewelerSkillMult(CREW.MAX_SKILL))+' at level '+CREW.MAX_SKILL+'). It raises their Energy rate and how fast they cut and set pieces. You need at least one jeweler assigned.');
      if(jl<CREW.MAX_SKILL) btn('💍 Train jewelers to level '+(jl+1)+' → ⚡'+EP(Math.round(CREW.JEWELER_COST*Math.pow(jl,1.5))).toLocaleString()+' · ⚡'+f2(pj)+' → '+f2(CREW.JEWELER_BASE*jewelerSkillMult(jl+1))+'/min each, a piece every ~'+_fmtMin((_jewelCutSecs()+JEWEL_SET_SECS)/jewelerSkillMult())+' → ~'+_fmtMin((_jewelCutSecs()+JEWEL_SET_SECS)/jewelerSkillMult(jl+1))+'',function(){ trainSkill('jeweler'); });
      else note('✅ Jeweler skill maxed.');
      // ── worker jewelry
      var C=S.crew||{}, JW=C.jewelry||[], VJ=C.vault||[], campJ=Object.keys(S.vault||{}).filter(function(k){ return k.indexOf('jewel_')===0 && S.vault[k]>0; });
      sec('💍 Worker jewelry — '+JW.length+' of '+(S.workers||0)+' workers wear a piece · crew ×'+jewelMult().toFixed(2));
      var TI=(C.tiers||[]).map(function(t){ return '<span style="color:'+t.color+'">'+t.name+'</span> +'+t.boost[0]+'–'+t.boost[1]+'% · '+t.days+' d'; }).join('<br/>');
      note('Give a piece of jewelry to a worker and the whole crew\'s Energy output rises by its boost, shared across the crew (up to ×1.6). The rarer and richer the piece (stone, carats, cut quality and metal), the bigger the boost and the longer it lasts before it\'s worn out:<br/>'+TI+'<br/>Pieces can come from your Market Vault, the Gem Workshop (crafted jewelry) or Merlin\'s showroom. The server pays idle camp income with this boost included.');
      if(JW.length) note(JW.map(function(j){ return (j.icon||'💍')+' <span style="color:'+(j.tierColor||'#ccc')+'">'+_esc(j.tierName||'')+'</span> '+_esc(j.name||j.assetId)+' <b style="color:#7cff9b">+'+j.boostPct+'%</b> · '+j.daysLeft+' d left'
        +(j.enchant?'<br/><span style="font-size:11px">✨ <b style="color:#c9a2ff">Enchanted</b> · <span style="color:#7cff9b">'+_esc(j.enchant.good)+'</span> · <span style="color:#ff8a8a">'+_esc(j.enchant.bad)+'</span></span>':''); }).join('<br/>'));
      // (Ryan 2026-10-20) magic likes to balance out: enchanted pieces give a blessing and a matching curse
      note('<span style="font-size:11px;color:#bba">✨ Some pieces wake up <b style="color:#c9a2ff">enchanted</b> when a worker puts them on (rarer pieces more often): a blessing — faster feet, a stronger back, luck, stamina or a Midas touch — always paid for with a matching curse (restless, greedy, fragile, heavy-footed or a hex on the crew). Which one depends on the stone.</span>'+((function(){ var e=(S.crew&&S.crew.effects)||{}, L=[]; if(e.speed) L.push('walk '+(e.speed>0?'+':'')+Math.round(e.speed*100)+'%'); if(e.rest) L.push('rest +'+Math.round(e.rest*100)+'%'); if(e.carry) L.push('carry +'+Math.round(e.carry)); if(e.wage) L.push('wages +'+Math.round(e.wage*100)+'%'); if(e.energy) L.push('energy +'+Math.round(e.energy*100)+'%'); return L.length?'<br/><b>Crew effects now:</b> '+L.join(' · '):''; })()));
      if((S.workers||0)<=JW.length) note(S.workers?'All your workers already wear jewelry.':'Hire workers first.');
      else {
        VJ.slice(0,8).forEach(function(v){ if(v.valueGold) note('<span style="font-size:11px;color:#bba">'+_esc(v.icon||'💍')+' '+_esc(v.name)+' — worth <b style="color:#ffd86b">'+Math.round(v.valueGold).toLocaleString()+' gold</b> (≈⚡'+Math.round(v.valueGold/10).toLocaleString()+') · <span style="color:'+(v.tierColor||'#ccc')+'">'+_esc(v.tierName||'')+'</span> · +'+v.boostPct+'% crew output for '+v.days+' days</span>'); var where=v.src==='vault'?'Market Vault ('+v.qty+')':v.src==='jewelry'?'Gem Workshop':'factory showroom'; btn('💍 Give '+v.tierName+' '+v.name+' (+'+v.boostPct+'%, '+v.days+' d) — '+where,function(){ _giveJewel(v.id,false,v); }); });
        campJ.slice(0,4).forEach(function(k){ var B=_jewelBreakdown(k); note(_jewelDetailsHtml(k, S.vault[k])); btn('💍 Give '+((CATALOG[k]&&CATALOG[k].name)||k)+' from the camp bank ('+S.vault[k]+')'+(B?' → +'+B.tier.boost+'% for '+B.tier.days+' d':''),function(){ _giveJewel(k,true); }); });
        if(!VJ.length&&!campJ.length) note('No jewelry yet. Your jewelers set cut gems into pieces at the jewelry table (they go to the bank), or buy jewelry in Market → Buy.');
      }
      if((S.workerTier||1)>CREW.MAX_TIER||(S.workerSkill.mine||1)>CREW.MAX_SKILL||(S.workerSkill.jeweler||1)>CREW.MAX_SKILL) note('ℹ️ This camp was trained past today\'s limits. The extra levels are kept, but they count as the max (crew tier '+CREW.MAX_TIER+', skill level '+CREW.MAX_SKILL+').');
    }
    else if(kind==='oilrig'){ title.textContent='🛢️ Oil Rig'; note('Pumps oil, not ore — it keeps earning after your claim is mined out, and adds a lasting value to the plot if you ever sell it. Tier: '+S.oilRig+'/3 · ~⚡'+(Math.min(3,S.oilRig||0)*0.25*60*marketMult()).toFixed(1)+'/hour (scales with the Energy market) · Condition: '+Math.round(S.cond.rig||100)+'%');
      note('👷 Your drill crew runs the rig: when the drills run low on fuel, one drill hand pumps oil here ('+(2*Math.max(1,S.oilRig||1))+' per trip) and refines it at the furnace — no extra workers needed. Oil: '+(S.oil||0)+' · Fuel: '+(S.fuel||0).toFixed(1));
      if(S.oilRig<3) btn('Buy / upgrade oil rig → ⚡'+EP(400*(S.oilRig+1)),buyOilRig);
      if(S.oilRig&&(S.cond.rig||100)<100) btn('🔧 Repair (1 bar + 5 wood)',function(){repairMachine('rig');}); }
    else if(kind==='portal'){ title.textContent='⛰️ Mine Entrance'; note(_groundLeftHtml(true));
      if(!S.unlockedRock){
        if(isDevUser()){
          note('🔧 <strong>Developer mode</strong> — bypassing mine gates. Sand reserve: '+(S.reserve||0)+'.'); }
        else if((S.reserve||0)>0){ note('⛏️ The mountain unseals when the <strong>sand pit is fully mined out</strong> — '+S.reserve+' minerals left up top. Exhaust the pit, then remove the planks (10 🪵 wood).'); }
        else { note('⛏️ The sand pit is exhausted — the mountain is ready to open! Remove the planks with 10 🪵 wood. Have: '+S.wood+' wood.'); }
        btn(isDevUser()?'🔧 Dev: Open rock mine (bypass)':'🪵 Remove planks → open rock mine (10 wood)',unlockRockMine); }
      else { note('⛰️ The rock mine — an underground maze of tunnels carved into the mountain. Deeper passages unlock as you mine.<br/>Current: '+(S.mineType==='rock'?'INSIDE ROCK MINE':'OUTSIDE'));
        note('Tunnel depth: '+(S.rockDepthTier||0)+'/3 · Mine the marked rock walls to open new branches and dead-end drifts.');
        btn(S.mineType==='rock'?'🏕️ Return to the surface camp':'⛰️ Enter the rock mine', switchMine);
        if(S.mineType==='rock'&&!S.tracks) btn('🛤️ Lay cart tracks (4 steel bars + 10 wood) → +25% gem yields',layTracks);
        if(S.tracks){
          var _cartPileCount=countMap(S.cartPile), _cartLoadCount=countMap(S.cartLoad);
          note('🛤️ Cart tracks: active · ⛽ Fuel: '+(S.fuel||0).toFixed(1)+' (winch needs ⛽1 per load)');
          if(_cartLoadCount>0) note('🛤️ Cart carrying '+_cartLoadCount+' items — arriving at ore pile in '+(S.cartTripAt?Math.max(0,Math.ceil((S.cartTripAt-Date.now())/1000))+'s':'soon')+'.');
          else if(_cartPileCount>0) note('🪨 '+_cartPileCount+' items waiting at the ore pile — walk over to collect.');
          else btn('🛤️ Load cart with backpack ore (⛽1 fuel / trip)',loadCart); } } }
    else if(kind==='gemportal'){ title.textContent='💎 Crystal Cavern — Gem Mine'; note(_groundLeftHtml(true)+(isMemberInMine()?'':'<div style="color:#ffd86b;font-size:12px;margin-top:4px">⭐ The crystal mine holds <b>'+Math.max(0,S.gemReserve||0).toLocaleString()+'</b> pieces of gem ore — mineable as a member only.</div>'));
      if(isDevUser()){
        note('🔧 <strong>Developer mode</strong> — bypassing gem mine gates. Rock reserve: '+(S.rockReserve||0)+'.');
        if(S.mineType==='gem') btn('🚪 Exit Crystal Cavern', exitGemMine);
        else btn('🔧 Dev: Enter Crystal Cavern (bypass)', enterGemMine);
      } else if((S.rockReserve||0)>0){
        note('💎 <strong>Crystal Cavern — sealed.</strong><br/>The cavern unseals when the ⛰️ rock mine is fully exhausted ('+S.rockReserve+' ore left in the seam). Members may then enter the final, richest tier of this plot.');
      } else if(isMemberInMine()){
        note('💎 <strong>Crystal Cavern — Gem Mine</strong><br/>The rock seam is spent and the cavern stands open. Rich in emeralds, rubies, diamonds & more — the final tier. Mine it out to fully develop this plot (max value + peak idle income).');
        if(S.mineType==='gem') btn('🚪 Exit Crystal Cavern', exitGemMine);
        else btn('💎 Enter Crystal Cavern (Gem Mine)', enterGemMine);
      } else {
        note('💎 <strong>Crystal Cavern — Gem Mine (Members Only)</strong><br/>The rock seam is exhausted — the cavern is unsealed! Connect your Solana wallet and hold ARAYA Energy (⚡), or purchase a membership, to enter.');
      } }
    else if(kind==='factoryportal'){ title.textContent='🏭 Gem Bot Factory';
      note('🧙 <strong>Merlin:</strong> “Welcome, traveller! Beyond this tunnel lies the Gem Bot Factory — printers, Gem Bots and the great supercomputer. Ask me anything.”');
      btn('🧙 Talk to Merlin', function(){ closePanel(); if(global.TMFactory3D&&global.TMFactory3D.merlinTalk) global.TMFactory3D.merlinTalk({ mine:true, enter:function(){ if(S&&S.factoryUnlocked) enterFactory(); else if(global.TMGemBot) global.TMGemBot.open('factory'); } }); });
      if(S.factoryUnlocked){ note('🏭 <strong>Your Gem Bot Factory</strong><br/>The tunnel teleports you to your 3D print farm and Gem Bot hall: build printers, start prints, collect parts, run your Gem Bots and hire technicians at the command desk.'); btn('🚪 Walk through the tunnel →', function(){ closePanel(); enterFactory(); }); }
      else { note('🔒 <strong>Gem Bot Factory — locked</strong><br/>A futuristic warehouse with up to 100 3D printers and 100 Gem Bot Minis. Opens at level 15 for 750,000 gold + 3,000 Energy (half price if you own a real Gem Bot).'); btn('🔓 Unlock the factory', function(){ closePanel(); if(global.TMGemBot) global.TMGemBot.open('factory', { onUnlock: function(){ S.factoryUnlocked=true; _refreshFactoryPortal(); } }); }); }
      btn('🤖 Gem Bot Mini — machine, designs & buy a real one', function(){ closePanel(); if(global.TMGemBot) global.TMGemBot.open(); });
      btn('💎 My in-game Gem Bot — buy one (4,200 gold) & cut my rough', function(){ closePanel(); if(global.TMGemBot) global.TMGemBot.open('machine', { prod: true }); }); }
    else if(kind==='gemwarehouse'){ title.textContent='💎 Gem Warehouse';
      btn('🏭 Enter the Gem Bot Factory (3D print farm & Gem Bot hall) →', function(){ closePanel(); if(S.factoryUnlocked) enterFactory(); else if(global.TMGemBot) global.TMGemBot.open('factory'); });
      btn('🤖 Gem Bot Mini — machine, designs & buy a real one', function(){ closePanel(); if(global.TMGemBot) global.TMGemBot.open(); });
      btn('💎 My in-game Gem Bot — buy one (4,200 gold) & cut my rough', function(){ closePanel(); if(global.TMGemBot) global.TMGemBot.open('machine', { prod: true }); });
      if(!isMemberInMine()){ note('💎 Gem Mine access requires an active membership or ARAYA Energy (⚡) holdings. Connect your Solana wallet in the Profile tab.'); }
      else {
        // Status
        var activeBots=_activeBotCount();
        var cutsPerHr=_gemBotCutRatePerHour();
        var maxWorkers=S.gemBots>0?Math.ceil(S.gemBots/GEM_MINE_BOTS_PER_WORKER):0;
        var gemVaultCount=countMap(S.gemVault||{});
        var wagePerHr=Math.round((S.gemWorkers||0)*GEM_MINE_WORKER_WAGE_PER_MIN*60);
        note('⚡ Energy Balance: <strong>'+Math.floor(playerEnergy()).toLocaleString()+'</strong><br/>🏭 Warehouse: '+(S.gemWarehouse?'<strong style="color:#9b30d4">BUILT</strong>':'Not built')+
          '<br/>🤖 Gem Bots: '+(S.gemBots||0)+'/'+GEM_MINE_MAX_BOTS+' installed'+
          '<br/>👷 Gem Workers: '+(S.gemWorkers||0)+'/'+maxWorkers+' (1 worker per '+GEM_MINE_BOTS_PER_WORKER+' bots)'+
          '<br/>⚡ Active bots: '+activeBots+' → 💎 '+cutsPerHr+' cuts/hr'+
          '<br/>💸 Worker wages: ⚡'+wagePerHr.toLocaleString()+'/hr'+
          '<br/>📦 Gem Vault: '+gemVaultCount+' cut stones waiting');
        if(gemVaultCount>0){
          var gvLines=Object.keys(S.gemVault).map(function(k){ var c=CATALOG[k]; return (c?_gi(k)+' '+c.name:k)+' ×'+S.gemVault[k]; });
          note('Vault contents: '+gvLines.join(', '));
          btn('📦 Collect to Bank vault (sell at the Bank)',collectGemVault);
        }
        if(!S.gemWarehouse){
          note('Build the Gem Warehouse to begin automated gem cutting. Costs ⚡'+EP(GEM_MINE_WAREHOUSE_COST).toLocaleString()+' ARAYA Energy'+usd(GEM_MINE_WAREHOUSE_COST)+'. Each Gem Bot cuts ~24 gems a day (≈'+Math.round(24*gemCutAvg()).toLocaleString()+' ⚡ of cut stones) and pays for itself in about a month after wages.');
          btn('🏭 Build Gem Warehouse → ⚡'+EP(GEM_MINE_WAREHOUSE_COST).toLocaleString(),buyGemWarehouse);
        } else {
          if((S.gemBots||0)<GEM_MINE_MAX_BOTS){
            btn('🤖 Buy 1 Gem Bot → ⚡'+EP(GEM_MINE_BOT_COST).toLocaleString()+' (have '+(S.gemBots||0)+'/'+GEM_MINE_MAX_BOTS+')',buyGemBot);
            var space10=Math.min(10,GEM_MINE_MAX_BOTS-(S.gemBots||0));
            if(space10>1) btn('🤖 Buy 10 Gem Bots → ⚡'+EP(GEM_MINE_BOT_COST*space10).toLocaleString(),buyGemBotTen);
          } else { note('✅ Warehouse fully stocked — 100 Gem Bots installed!'); }
          if((S.gemBots||0)>0){
            if((S.gemWorkers||0)<maxWorkers) btn('👷 Hire Gem Worker → ⚡'+EP(GEM_MINE_WORKER_HIRE_COST).toLocaleString()+'/hire (wages ⚡'+GEM_MINE_WORKER_WAGE_PER_MIN+'/min each)',hireGemWorker);
            if((S.gemWorkers||0)>0) btn('👷 Release 1 Gem Worker',fireGemWorker);
          }
          note('');
          note('ℹ️ Gem bots cut stones around the clock. Each active bot cuts '+GEM_MINE_BOT_CUTS_PER_HOUR+' gem/hr. Workers must be hired to operate the bots (1 worker per '+GEM_MINE_BOTS_PER_WORKER+' bots). Cut stones auto-deposit here; collect them to your Bank vault to sell.');
        }
      } }
    else if(kind==='drill'){ title.textContent='🛠️ Automated Drill';
      if(!S.drill){ note('Build an automated drill from 10 🧱 metal bars (smelt ore at the furnace). Bars: '+S.barsCount); btn('Build drill (10 bars)',buildDrill); }
      else {
        var _dCond=Math.round(S.cond.drill||100);
        var _dWorkers=S.workerJobs.drill||0;
        var _dOreTotal=countMap(S.drillOre||{});
        var _dCount=S.drillCount||1;
        note('Drills owned: '+_dCount+'/'+DRILL_MAX+' · Drill tier '+S.drill+'/3 · Condition: '+_dCond+'%'+(_dCond<50?' ⚠️ Needs repair!':_dCond<80?' — wearing down':' — good')+
          '<br/>⛽ Fuel: '+(S.fuel||0).toFixed(1)+' (refine at the furnace)'+
          '<br/>👷 Drill crew: '+_dWorkers+' of '+_drillSeats()+' seats ('+DRILL_SEATS+' per drill) — each drill needs at least 1 hand to run'+
          '<br/>🪨 Drill ore waiting: '+_dOreTotal+' pieces (workers collect and bank this each cycle)'+
          '<br/>⬇️ Boring through: <b>'+({sand:'⛏️ the sand pit',rock:'⛰️ the rock seam (rough gems & hard-rock ore)',crystal:'💎 the crystal horizon (emerald, ruby, diamond…)'})[_drillStage()]+'</b>'+
          '<br/>The drill keeps going deeper: when the sand pit is mined out it bores into the rock seam, and when that is exhausted it reaches the crystal horizon'+(isMemberInMine()?'':' (members only — non-members keep drilling rock)')+'. Helipad drones are what fly beyond the claim.');
        if(_dOreTotal>0){
          var _dOreLines=Object.keys(S.drillOre).map(function(id){ var c=CATALOG[id]; return (c?_gi(id)+' '+c.name:id)+' ×'+S.drillOre[id]; });
          note('Ore types: '+_dOreLines.join(', '));
        }
        if(_dWorkers>0 && (S.fuel||0)<1) note('⚠️ Out of fuel — drill idle. Refine fuel at the 🔥 Furnace (2 oil + 1 wood → 3 fuel).');
        if(_dWorkers===0) note('⚠️ No worker at the drills — add a hand to a drill below to start producing ore.');
        note('<b style="color:#ffd86b">👷 Crew per drill</b> — every drill has its own crew of up to '+DRILL_SEATS+' (one runs the lever, one hauls ore). Unassigned workers: <b>'+unassignedWorkers()+'</b>'+(S._nearDrillIdx!=null?' · you are at <b>Drill '+(S._nearDrillIdx+1)+'</b>':''));
        _drillCrewRows(b,function(){ openBuilding('drill'); });
        if(S.drill<3) btn('⬆️ Upgrade drill tier → '+(10*(S.drill+1))+' bars (have '+S.barsCount+')',buildDrill);
        if(_dCount<DRILL_MAX) btn('➕ Buy another drill → 20 bars (have '+S.barsCount+') — more ore per cycle, digs deeper faster',buyExtraDrill);
        if(_dCond<100) btn('🔧 Repair drill (1 bar + 5 wood)',function(){repairMachine('drill');});
      } }
    else if(kind==='sluice'){ title.textContent='🧺 Sluice';
      if(!S.sluice){ note('A sluice washes pay-dirt around the clock — the gold-rush way. Needs 6 🧱 bars + 20 🪵 wood, and ⛽ fuel to run.'); btn('Build sluice (6 bars + 20 wood)',buildSluice); }
      else { note('Condition: '+Math.round(S.cond.sluice||100)+'% · Fuel: '+(S.fuel||0).toFixed(1)+' (refine at the furnace). Gold/silver ore must be washed here before smelting.');
        // Show jar accumulation — washed ore collects in jars next to the sluice
        var _jarItems=Object.keys(S.washedOre);
        if(_jarItems.length){
          note('🫙 Jars of concentrate ready ('+S.washedCount+' pieces): '+_jarItems.map(function(id){ var c=CATALOG[id]; return (c?_gi(id)+' '+c.name:id)+' ×'+S.washedOre[id]; }).join(', ')+'  — take to the 🔥 Furnace to smelt into bars.'); }
        else { note('No washed concentrate yet. Run the sluice to fill the jars.'); }
        if(S.washJob) note('⏳ Washing '+S.washJob.count+' ore — ready in '+Math.max(0,Math.ceil((S.washJob.readyAt-Date.now())/1000))+'s');
        else btn('🧺 Wash gold/silver ore for furnace (timed)',washOreForSmelting);
        if((S.cond.sluice||100)<100) btn('🔧 Repair (1 bar + 5 wood)',function(){repairMachine('sluice');}); } }
    else if(kind==='facet'){ title.textContent='💠 Faceting Shop';
      if(!S.facet){ note('Turn rough gems into cut gems (2.5×) and craft 💍 jewelry (4.5×). Faceting grants big XP.'); btn('Build faceting machine (8 bars)',buildFacet); }
      else {
        if(!hasJeweler()&&!S.gemBot){ note('The machine needs a skilled 💎 jeweler worker assigned at the Train Conductor. Or build 🤖 MERLIN\'S GEM BOT to automate it.');
          btn("🤖 Build Merlin's GEM BOT (15 bars)",buildGemBot); }
        else if(!S.gemBot){ var st=S.facetJob?S.facetJob.step:0; var gname=S.facetJob?(CATALOG[S.facetJob.gemId]||{}).name:null;
          note('Assigned jewelers: '+(S.workerJobs.jeweler||0)+' (skill '+(S.workerSkill.jeweler||1)+')');
          note(S.facetJob?('Cutting '+gname+' — step '+(st+1)+'/'+FACET_STEPS.length+':<br/><b>'+FACET_STEPS[st]+'</b>'):'Manual bench ready. Each step costs 4💪 and grants XP — the craftsman\'s way.');
          btn(S.facetJob?('▶ '+FACET_STEPS[st]+' (+3 XP)'):'▶ Start cutting the next rough gem',facetStep);
          btn("🤖 Upgrade: build Merlin's GEM BOT (15 bars) — automate it",buildGemBot); }
        else { note('🤖 GEM BOT online — '+GEMBOT_SHAPES.length+' cut designs loaded. It runs the full dop→preform→facet→polish sequence automatically.');
          btn('💠 GEM BOT: facet all rough gems (+8 XP each)',facetGems); }
        note('💍 Take cut gems to the Jewelry Crafting Table next door to set them and sell at the Bank.'); } }
    else if(kind==='jewelry'){ title.textContent='💍 Jewelry Crafting Table';
      if(!S.jewelryTable){ note('Build a jewelry crafting table here to set cut gems into gold/silver settings. Needs 4 🧱 bars + 5 🪵 wood.'); btn('Build jewelry table (4 bars + 5 wood)',buildJewelryTable); }
      else {
        var cutKeys=Object.keys(S.inventory).filter(function(k){return k.indexOf('cut_')===0;});
        note('Set cut gems in metal settings to create jewelry (4.5× gem value). Needs 💠 cut gems + 🧱 bars.');
        if(cutKeys.length){ note('Cut gems ready: '+cutKeys.map(function(k){ var c=CATALOG[k]; return (c?_gi(k)+' '+c.name:k)+' ×'+S.inventory[k]; }).join(', ')); }
        else { note('No cut gems yet — facet rough gems at the 💠 Faceting Shop first.'); }
        btn('💍 Craft jewelry (cut gem + bar → jewelry +15 XP each)',craftJewelry);
        var jewKeys=Object.keys(S.inventory).filter(function(k){return k.indexOf('jewel_')===0;});
        if(jewKeys.length){ note('Ready to sell at the 🏦 Bank (tap for the full breakdown):'+jewKeys.map(function(k){ return _jewelDetailsHtml(k, S.inventory[k]); }).join('')); } } }
    else if(kind==='orePile'){ title.textContent='🪨 Ore Pile';
      var pileCount=countMap(S.cartPile);
      note('Ore carried out of the rock mine by the cart collects here. Walk to the pile and collect it.');
      if(pileCount>0){
        note('Items waiting: '+Object.keys(S.cartPile).map(function(k){ var c=CATALOG[k]; return (c?_gi(k)+' '+c.name:k)+' ×'+S.cartPile[k]; }).join(', '));
        btn('🪨 Collect ore from pile ('+pileCount+' items)',collectOrePile); }
      else { note('The pile is empty. Load the cart at the ⛰️ Mine Entrance to bring ore out.'); }
      if(S.cartTripAt && S.cartTripAt>Date.now()) note('⏳ Cart delivering in '+Math.ceil((S.cartTripAt-Date.now())/1000)+'s…'); }
    else if(kind==='well'){ title.textContent='🪣 Well';
      if(!S.wellDug){ note('A dry hole for now. Dig down to the water table (12💪) — the well feeds your buckets AND the sluice pump.'); btn('⛏️ Dig the well (12💪)',function(){ if(S.stamina<12){S.hud.msg('💪 Too tired to dig the well');return;} S.stamina-=12; S.wellDug=true; addXp(8); persist(); S.hud.refresh(); S.hud.msg('💧 You struck water! The well is flowing.'); openBuilding('well'); }); }
      else { note('Fresh well water. Buckets: '+S.waterBkt+'/2 · feeds the 🧺 sluice pump next door.'); btn('Fill buckets',fillBucket); } }
    else if(kind==='helipad'){
      title.textContent='🚁 Drone Helipad';
      if(!S.helipadOwned){
        note('The helipad is your drone command center. Unlock it to deploy the fully mobile <strong>tank-tread rover drone</strong> — it flies from the pad, scouts the claim, collects ore on its treads, drives to the bank to deposit, then returns to recharge. Also manage your entire mine drone fleet from here.');
        note('The rover drone flies via quad rotors and navigates heavy terrain on rubber tank treads. After collecting, it drives overland to the bank, deposits ore, then flies back to the helipad to recharge — repeating the cycle automatically.');
        note('<b>Cost: ⚡250 ARAYA Energy (⚡)</b>');
        btn('🚁 Unlock Helipad & Deploy Rover Drone → ⚡'+EP(250), buyHelipad);
      } else {
        // Survey rover status
        if(S._droneAi){
          var roverState=S._droneAi.state.replace(/_/g,' ');
          note('🤖 <b>Survey Rover</b> status: <strong>'+roverState+'</strong>');
        } else {
          note('🤖 Survey Rover: <strong>docked</strong>');
        }
        note('The rover patrols the claim and collects ore. Extra mine drones (#2+) fly into the distance to scavenge bonus ore — idle income continues even when all mines are depleted!');
        // Mine drone fleet
        var ownedDrones=S.mineDrones||[];
        note('<hr style="border-color:rgba(0,180,255,0.2);margin:8px 0"/><b>Mine Drone Fleet</b> — Drone #1 collects drill ore; extra drones scavenge remote areas for bonus ore:');
        if(ownedDrones.length===0){
          note('No mine fleet drones owned yet. Buy one below!');
        } else {
          ownedDrones.forEach(function(d){
            (function(droneId,slotIndex,deployed){
              var def=MINE_DRONE_CATALOG[droneId]; if(!def) return;
              var rtDrone=S._droneFleet&&S._droneFleet.find(function(dr){ return dr.def.id===droneId&&dr.slotIndex===slotIndex; });
              var stateLabel=rtDrone?rtDrone.ai.state.replace(/_/g,' '):(deployed?'active':'docked');
              var roleNote=slotIndex===0?'(hauls drill ore to the bank)':'(prospects rock ore in the hills once the pit is worked out)';
              note(def.icon+' <b>'+def.name+'</b> #'+(slotIndex+1)+' '+roleNote+' — '+stateLabel
                +'<br/><span style="font-size:10px;color:#888;">⚡'+def.arayaCostPerCycle+' fuel/trip · carries '+def.oreCapacity+' ore · hauls drill ore to the bank, prospects rock ore in the hills</span>');
              if(deployed){
                btn('⏹ Recall '+def.name+' #'+(slotIndex+1), function(){ _recallMineDroneFromPanel(droneId, slotIndex); });
              } else {
                btn('▶ Deploy '+def.name+' #'+(slotIndex+1), function(){ _deployMineDroneFromPanel(droneId, slotIndex); });
              }
              // Upgrade buttons for this drone
              var dData=(S.mineDrones||[]).find(function(dd){ return dd.droneId===droneId&&dd.slotIndex===slotIndex; });
              var applied=dData&&dData.appliedUpgrades||[];
              var availUpgrades=Object.keys(def.upgrades||{}).filter(function(u){ return applied.indexOf(u)===-1; });
              if(availUpgrades.length>0){
                availUpgrades.forEach(function(uid){
                  var uDef={prop:{name:'High-Speed Props',cost:2000,icon:'🌀'},body_cavity:{name:'Cargo Bay Expansion',cost:3000,icon:'📦'},scanner:{name:'Deep-Vein Scanner',cost:4000,icon:'📡'}}[uid];
                  if(!uDef) return;
                  btn(uDef.icon+' Upgrade: '+uDef.name+' → '+uDef.cost+'g',function(){ _upgradeMineDroneFromHelipad(droneId,slotIndex,uid,uDef.cost); });
                });
              }
            })(d.droneId, d.slotIndex, !!d.deployed);
          });
        }
        // Buy drone buttons
        var nMk1=(S.mineDrones||[]).filter(function(d){ return d.droneId==='mine_drone_basic'; }).length, nMk2=(S.mineDrones||[]).filter(function(d){ return d.droneId==='mine_drone_advanced'; }).length;
        note('<hr style="border-color:rgba(0,180,255,0.2);margin:8px 0"/><b>Claim Crawlers</b> — your camp\'s haulers and prospectors (paid in gold 💰). They are not workers: they don\'t earn Energy. While the sand pit has ore they ferry what the drill digs into the bank vault. Once it\'s worked out they fly into the hills and bring back <b>rock ore</b> (sell, smelt or ship it). Each trip burns a little Energy as fuel. Up to '+MINE_DRONE_MAX_PER_TYPE+' of each model.');
        if(nMk1<MINE_DRONE_MAX_PER_TYPE) btn('🤖 Buy Claim Crawler Mk I ('+nMk1+'/'+MINE_DRONE_MAX_PER_TYPE+') → 5,000💰 · carries 3 ore · ⚡2 fuel/trip',function(){ _buyMineDroneFromHelipad('mine_drone_basic'); }); else note('🤖 Claim Crawler Mk I: '+nMk1+'/'+MINE_DRONE_MAX_PER_TYPE+' — maxed.');
        if(nMk2<MINE_DRONE_MAX_PER_TYPE) btn('🦾 Buy Claim Crawler Mk II ('+nMk2+'/'+MINE_DRONE_MAX_PER_TYPE+') → 20,000💰 · carries 6 ore, faster · ⚡3 fuel/trip',function(){ _buyMineDroneFromHelipad('mine_drone_advanced'); }); else note('🦾 Claim Crawler Mk II: '+nMk2+'/'+MINE_DRONE_MAX_PER_TYPE+' — maxed.');
        if(S._tr3bUnlocked){   // 🛸 TOP SECRET — uncovered at Area 51
          var nTr=(S.mineDrones||[]).filter(function(d){ return d.droneId==='tr3b_astra'; }).length;
          note('<hr style="border-color:rgba(255,90,40,0.35);margin:8px 0"/><b style="color:#ff8a5a">🛸 TOP SECRET — TR-3B Astra</b><br/><span style="font-size:11px;color:#bbb">Clearance granted by your land at Groom Lake. A silent anti-gravity triangle: carries 12 ore, flies a 75 s cycle and ranges far into the hills on prospecting runs (×2.2 a Mk II).</span>');
          if(nTr<MINE_DRONE_MAX_PER_TYPE) btn('🛸 Requisition TR-3B Astra ('+nTr+'/'+MINE_DRONE_MAX_PER_TYPE+') → 75,000💰 · carries 12 ore · ⚡4 fuel/trip',function(){ _buyMineDroneFromHelipad('tr3b_astra'); }); else note('🛸 TR-3B Astra: '+nTr+'/'+MINE_DRONE_MAX_PER_TYPE+' — hangar full.');
        }
      }
    }
    else if(kind==='inventory'){ title.textContent='🎒 Backpack'; _renderInventory(b); }
    else if(kind==='settings'){ title.textContent='⚙️ Settings'; note('Manage your session.'); btn('🎒 Backpack & resources',function(){openBuilding('inventory');}); btn('🚪 Leave mine',exit); btn('📖 Replay tutorial',function(){ try{localStorage.removeItem('cfgMine3dTutorial');localStorage.removeItem('cfgMine3dTutorial2');localStorage.removeItem('cfgMine3dTutorial3');}catch(e){} closePanel(); maybeTutorial(); }); }
    S.el.panel.style.display='block'; _panelShown();
  }

  /* Tutorial */
  /* Interactive camp tour: spotlights the real controls and waits for the player to use them. */
  // Tour helper: turn the camera toward a building and drop a pulsing marker over it (the guide spotlights the marker).
  function _tourPoint(kind){
    var g=S&&S.buildings&&S.buildings[kind]; if(!g||!S.camera) return null;
    var me=S.miner?S.miner.position:S.camera.position, dx=g.position.x-me.x, dz=g.position.z-me.z;
    S.yaw=Math.atan2(-dx,-dz); S.pitch=-0.08;
    var m=document.getElementById('tm-tour-mark');
    if(!m){ m=document.createElement('div'); m.id='tm-tour-mark'; m.style.cssText='position:fixed;width:74px;height:74px;margin:-37px 0 0 -37px;border-radius:50%;border:3px solid #7cff9b;box-shadow:0 0 18px #7cff9b;pointer-events:none;z-index:100940;animation:tmgB 1s infinite'; document.body.appendChild(m); }
    var place=function(){ if(!S||!S.camera||!m.isConnected) return; var v=new S.THREE.Vector3(g.position.x,g.position.y+2.4,g.position.z).project(S.camera), r=S.canvas.getBoundingClientRect();
      if(v.z>1){ m.style.display='none'; return; } m.style.display='block'; m.style.left=(r.left+(v.x+1)/2*r.width)+'px'; m.style.top=(r.top+(1-v.y)/2*r.height)+'px'; };
    clearInterval(_tourPoint._t); _tourPoint._t=setInterval(place,120); setTimeout(place,60);
    return m;
  }
  function _tourUnpoint(){ clearInterval(_tourPoint._t); var m=document.getElementById('tm-tour-mark'); if(m) m.remove(); }
  function guidedMineTour(){
    var G=global.TMGuide; if(!G||!S) return false;
    var p0=S.miner?{x:S.miner.position.x,z:S.miner.position.z}:null, dug0=Object.keys(S.cellDepth||{}).length, bag0=S.invCount||0;
    var moved=function(){ return S&&S.miner&&p0&&Math.hypot(S.miner.position.x-p0.x,S.miner.position.z-p0.z)>2.5; };
    var panelOpen=function(){ return S&&S.el&&S.el.panel&&S.el.panel.style.display!=='none'; };
    G.run([
      { title:'⛏️ Your mining camp', body:'This is <b>your plot in 3D</b>. What lies underground comes from the real geology of this spot on Earth. Here you dig ore, wash it, smelt bars, cut gems — and turn it all into <b>⚡ Energy</b>.', next:'Show me →' },
      { title:'🕹️ Walk around', target:'#cfg-m3d-joy', wait:moved, doText:'Drag the joystick (or use WASD)', skipAfter:15000, body:'Drag the joystick to walk; drag anywhere else on the screen to look around.' },
      { title:'⛏️ Dig', target:'#cfg-m3d-dig', wait:function(){ return Object.keys(S.cellDepth||{}).length>dug0||(S.invCount||0)>bag0; }, doText:'Tap DIG a few times', skipAfter:15000, body:'Dig into the ground. The deeper you go, the rarer and more valuable the minerals — but it gets dark below ~6 m, so you\'ll want a lantern. Watch your 💪 stamina.' },
      { title:'🎒 Your backpack', target:'#cfg-m3d-bag', body:'Everything you dig goes into your backpack. When it\'s full, sell at the <b>💰 Merchant</b> or store it in the <b>🏦 Bank</b> vault.' },
      { title:'⚡ Your Energy & what it earns', target:'#cfg-m3d-tmpill', body:'This is your <b>Energy</b> balance and how fast your camp is earning it.<ul><li><b>Sell ore</b> at the Merchant, <b>bars</b> (2× ore value) at the Bank.</li><li><b>Workers, the drill and the oil rig</b> keep earning while you\'re away — that\'s your idle income.</li><li>Above your daily Energy allowance, earnings are <b>banked</b>, not lost.</li></ul>' },
      { title:'💰 Sell your first ore', target:function(){ var a=document.getElementById('cfg-m3d-action'); return a&&a.offsetParent?a:null; }, wait:function(){ return S&&S.nearBuilding==='merchant'&&panelOpen(); }, doText:'Walk to the 💰 Merchant, then tap the round button', skipAfter:25000, body:'Walk up to the <b>💰 Merchant</b> (the trading post). A round button appears — tap it, then <b>Resources — Buy / Sell</b>. Ore sells for <b>⚡ Energy at live market prices</b>. Every building works the same way: walk up, tap the round button.', after:function(){ try{ closePanel(); }catch(e){} } },
      { title:'🛒 The General Store', target:'#cfg-m3d-shop', wait:panelOpen, doText:'Tap the store button', skipAfter:12000, body:'Buy better shovels, a lantern and oil, a bigger backpack, and hire workers here.', after:function(){ try{ closePanel(); }catch(e){} } },
      { title:'🚂 The Conductor — idle miners', target:function(){ return _tourPoint('train'); }, pad:4, body:'This is the <b>train station</b>. Talk to the <b>Conductor</b> to <b>hire idle miners</b> — they ride out, dig and haul ore for you <b>while you\'re offline</b>, and their earnings come back as Energy. More (and better) miners means more idle income.', after:_tourUnpoint },
      { title:'⛰️ The Rock Mine', target:function(){ return _tourPoint('portal'); }, pad:4, body:'The <b>Rock Mine</b> entrance is boarded up for now. Mine your <b>sand pit all the way down</b> and it opens: a maze of tunnels in the mountain with <b>richer ore and rough gems</b>. Bring a lantern — it\'s dark down there.', after:_tourUnpoint },
      { title:'💎 The Crystal Cavern (members)', target:function(){ return _tourPoint('gemportal'); }, pad:4, body:'Beside it glows the <b>Crystal Cavern</b> — <b>members only</b>. It\'s rich in <b>rough gemstones</b> (emeralds, rubies, sapphires, diamonds) plus <b>silver and gold</b>. Members unlock it from Profile → Membership.', after:_tourUnpoint },
      { title:'🔥 From ore to money', body:'<ul><li><b>Chop trees</b> for wood and dig <b>clay</b> to build a 🧺 sluice and 🔥 furnace.</li><li>Wash gold/silver ore in the sluice, then <b>smelt bars</b> — bars sell for twice the ore.</li><li>Walk up to any building and tap the round button that appears to use it.</li></ul>' },
      { title:'💎 Gems & deeper mines', body:'<ul><li>Rough gems go to the <b>💠 faceting shop</b> — cut them by hand on the lapidary bench, set them in jewelry, or trade them.</li><li>Empty the sand pit to open the <b>⛰️ Rock Mine</b>; members also get the <b>💎 Crystal Cavern</b>.</li></ul>' },
      { title:'💤 Idle income', body:'<ul><li><b>Hire workers</b> at the store — they dig and deposit while you\'re away.</li><li>Build the <b>drill</b> (10 metal bars) and the <b>oil rig</b> for steady Energy.</li><li>When you come back, your camp\'s idle Energy is collected automatically — free players collect up to 24 h, members much longer.</li><li>Your <b>2D map plots</b> keep mining gold at the same time.</li></ul>' },
      { title:'🚪 Leaving & coming back', target:'#cfg-m3d-exit', body:'Tap ✕ to go back to the map — your camp keeps earning. <b>⚙️ Settings → Replay tutorial</b> shows this tour again. Happy mining!', next:'Start mining ⛏️' },
    ], { key:'cfgMine3dTutorial3', z:100950, onDone:_tourUnpoint });
    return true;
  }
  function maybeTutorial(){
    var done; try{ done=localStorage.getItem('cfgMine3dTutorial3'); }catch(e){}
    if(done) return;
    if(guidedMineTour()) return;
    var steps=[
      '⛏️ Welcome to TerraMine!\n\nYou are standing at your mining claim — a unique plot of land whose mineral deposits are drawn from real-world geology. Dig down to uncover gold, gems, and ore!',
      '🕹️ Joystick (bottom-left) to walk — WASD/arrows on desktop. Drag on the screen to look around.',
      '⛏️ Tap DIG (or the ground) to dig. Deeper = rarer, more valuable minerals. Watch 💪 stamina.',
      '💎 Tap exposed nuggets to collect them into your 🎒 backpack. Rough gems are especially valuable — take them to the 💠 Faceting Shop!',
      '🌲 Chop trees for 🪵 wood and dig 🟤 clay in the camp area. Build a 🧺 sluice to wash gold/silver ore, then smelt in the 🔥 furnace into bars.',
      '🏪 Sell ore at the 💰 Merchant, bars at the 🏦 Bank, upgrade at the 🛒 General Store. Hire 🚂 workers and buy a 🛢️ oil rig for idle income.',
      '🕯️ Below ~6m it gets DARK. Buy a lantern and lamp oil at the General Store to keep digging deep.',
      '⛰️ Rock Mine: walk to the MINE ENTRANCE portal to enter the underground rock mine tunnel maze — a real 3D corridor system with rarer ore and rough gems.\n\n💎 Crystal Cavern: beside it is a members-only portal glowing with gem light — emeralds, rubies & diamonds await!'
    ];
    var i=0,tut=S.overlay.querySelector('#cfg-m3d-tut'),body=S.overlay.querySelector('#cfg-m3d-tut-body'),next=S.overlay.querySelector('#cfg-m3d-tut-next');
    tut.style.display='flex'; body.textContent=steps[0];
    next.onclick=function(){ i++; if(i>=steps.length){ tut.style.display='none'; try{localStorage.setItem('cfgMine3dTutorial','1');}catch(e){} return;} body.textContent=steps[i]; next.textContent=i===steps.length-1?'Start digging ⛏️':'Got it →'; };
  }

  /* Loop */
  var _last=performance.now();
  function loop(){
    if(!S||S.disposed) return;
    S.raf=requestAnimationFrame(loop);
    if(global.__tmFactoryOpen){ _last=performance.now(); return; }   // the factory is open on top — don't draw the camp too
    if(S._ctxLost || document.visibilityState==='hidden'){ _last=performance.now(); return; }   // graphics paused / app in background
    if(S._mobile && performance.now()-_last<30){ return; }   // phones: ~30 fps keeps them cool and under the memory limit
    var now=performance.now(), dt=Math.min(0.05,Math.max(0.001,(now-_last)/1000)); _last=now;
    var wallNow=Date.now();
    if(!S._campStart){ S._campStart=wallNow; try{ S._ratePerSec=localStorage.getItem('tmRateUnit')==='s'; }catch(e){} }
    _liveBalances(dt);
    if(wallNow-(S._lastSettle||wallNow)>=60000){ S._lastSettle=wallNow; if(Math.abs(_localEnergy)>=0.5||_settle.inflight) _settleCamp(); }
    if(!S._lastSettle) S._lastSettle=wallNow;
    // keep server-side balances fresh while playing (market sales, investments, payouts from elsewhere)
    if(wallNow-(S._lastSync||wallNow-60000)>=120000 && document.visibilityState==='visible'){ S._lastSync=wallNow;
      try{ if(global.cfgGame&&global.cfgGame._syncPlayer){ var pr=global.cfgGame._syncPlayer(); if(pr&&pr.catch) pr.catch(function(){}); } }catch(e){} }
    var strafe=S.move.x, fwd=S.move.y;
    if(S.keys.left)strafe-=1; if(S.keys.right)strafe+=1; if(S.keys.up)fwd+=1; if(S.keys.down)fwd-=1;
    var len=Math.hypot(strafe,fwd), moving=len>0.01;
    if(moving){ strafe/=Math.max(1,len); fwd/=Math.max(1,len);
      var sp=6.2*(1+((S.upgrades.boots||1)-1)*0.18)*dt, sy=Math.sin(S.yaw), cy=Math.cos(S.yaw);
      var stepX=(-sy*fwd+cy*strafe)*sp, stepZ=(-cy*fwd-sy*strafe)*sp;
      var nextX=Math.max(-55,Math.min(55,S.miner.position.x+stepX));
      var nextZ=Math.max(-55,Math.min(55,S.miner.position.z+stepZ));
      if(S.mineType==='rock'){
        var gi2=S.gridInfo;
        // Auto-exit: player walks south past the entrance boundary
        if(nextZ > gi2.half - 0.25 && S.miner.position.z > gi2.half - gi2.CELL){
          if(!S._exitingRock){ S._exitingRock=true; S.hud.msg('🚶 Leaving the rock mine — returning to the main camp…'); setTimeout(switchMine,300); }
        } else {
          if(_isPointInsideUnlockedRockTunnel(nextX,nextZ,0.12)){ S.miner.position.x=nextX; S.miner.position.z=nextZ; }
          else {
            if(_isPointInsideUnlockedRockTunnel(nextX,S.miner.position.z,0.12)) S.miner.position.x=nextX;
            if(_isPointInsideUnlockedRockTunnel(S.miner.position.x,nextZ,0.12)) S.miner.position.z=nextZ;
          }
        }
      } else if(S.mineType==='gem'){
        // Crystal Cavern: same maze corridor as rock mine, all tiers open
        var gi2=S.gridInfo;
        // Auto-exit: walk south past the entrance boundary
        if(nextZ > gi2.half - 0.25 && S.miner.position.z > gi2.half - gi2.CELL){
          if(!S._exitingGem){ S._exitingGem=true; S.hud.msg('🚶 Leaving the Crystal Cavern — returning to the rock mine…'); setTimeout(exitGemMine,300); }
        } else {
          if(_isPointInsideUnlockedRockTunnel(nextX,nextZ,0.12)){ S.miner.position.x=nextX; S.miner.position.z=nextZ; }
          else {
            if(_isPointInsideUnlockedRockTunnel(nextX,S.miner.position.z,0.12)) S.miner.position.x=nextX;
            if(_isPointInsideUnlockedRockTunnel(S.miner.position.x,nextZ,0.12)) S.miner.position.z=nextZ;
          }
        }
      } else {
        // walls are solid: slide along them instead of walking through
        S._blockedBy=null;
        if(!_campBlocked(nextX,nextZ)){ S.miner.position.x=nextX; S.miner.position.z=nextZ; }
        else if(S._blockedBy && now-(S._boardMsgAt||0)>6000){ S._boardMsgAt=now;
          if(S._blockedBy==='factoryportal'){ S.hud.msg('🔒 The Gem Bot Factory is locked — tap 🏭 to unlock it (level 15).'); }
          else S.hud.msg(S._blockedBy==='portal' ? ((S.reserve||0)>0 ? '🪵 The rock mine is boarded up — mine out the sand pit first ('+S.reserve+' minerals left), then pry the planks off (10 🪵).' : '🪵 The sand pit is mined out! Open the entrance menu to pry off the planks (10 🪵).')
                                            : '🪵 The Crystal Cavern is for members only — get a membership in the Profile tab to pry these boards off.'); }
        else if(!_campBlocked(nextX,S.miner.position.z)) S.miner.position.x=nextX;
        else if(!_campBlocked(S.miner.position.x,nextZ)) S.miner.position.z=nextZ;
        else if(_campBlocked(S.miner.position.x,S.miner.position.z)){ S.miner.position.x=nextX; S.miner.position.z=nextZ; }   // never trap a player spawned inside
        // Walk-through mine portals: auto-enter when player walks up to the doorway
        // (no panel/button needed — just walk in, like a real mine entrance)
        var _mpp=S.buildings&&S.buildings.portal, _mgp=S.buildings&&S.buildings.gemportal;
        var _mpx=S.miner.position.x, _mpz=S.miner.position.z;
        if(_mpp&&rockOpen()&&!S._enteringRock){
          var _mpd=(_mpp.position.x-_mpx)*(_mpp.position.x-_mpx)+(_mpp.position.z-_mpz)*(_mpp.position.z-_mpz);
          if(_mpd<3.5){ S._enteringRock=true; S.hud.msg('⛰️ Entering the rock mine tunnel…'); setTimeout(switchMine,400); }
        }
        var _mfp=S.buildings&&S.buildings.factoryportal;
        if(_mfp&&S.factoryUnlocked&&!S._enteringFac&&!global.__tmFactoryOpen){
          var _mfd=(_mfp.position.x-_mpx)*(_mfp.position.x-_mpx)+(_mfp.position.z-_mpz)*(_mfp.position.z-_mpz);
          if(_mfd<3.5){ S.hud.msg('🏭 Stepping into the factory tunnel…'); enterFactory(); }
        }
        if(_mgp&&isMemberInMine()&&!S._enteringGem){
          var _mgd=(_mgp.position.x-_mpx)*(_mgp.position.x-_mpx)+(_mgp.position.z-_mpz)*(_mgp.position.z-_mpz);
          if(_mgd<3.5){ S._enteringGem=true; S.hud.msg('💎 Entering the Crystal Cavern…'); setTimeout(enterGemMine,400); }
        }
      }
    }
    var p=S.miner.position; p.y=terrainHeightAt(p.x,p.z);
    var cam=S.camera;
    cam.position.set(p.x,p.y+1.55,p.z);
    S._euler=S._euler||new S.THREE.Euler(0,0,0,'YXZ');
    S._euler.set(S.pitch,S.yaw,0); cam.quaternion.setFromEuler(S._euler);
    // Player torch follows the view so the cavern reveals ahead of you (ameo-style).
    if(S.caveTorch){
      var fk=0.86+Math.sin(now*0.017)*0.09+Math.sin(now*0.043)*0.05;
      S._torchFwd=(S._torchFwd||new S.THREE.Vector3()).set(0,0,-1).applyQuaternion(cam.quaternion);
      var tx=cam.position.x+S._torchFwd.x*1.4, ty=cam.position.y+0.5+S._torchFwd.y*1.4, tz=cam.position.z+S._torchFwd.z*1.4;
      S.caveTorch.position.set(tx,ty,tz);
      S.caveTorch.intensity=(S.mineType==='gem'?3.5:4.2)*fk;
      if(S.caveTorchFill){ S.caveTorchFill.position.set(cam.position.x,cam.position.y+0.3,cam.position.z); S.caveTorchFill.intensity=(S.mineType==='gem'?1.8:2.0)*fk; }
    }
    // Animate crystal mine lights (pulsing glow effect)
    if(S.crystalLights&&S.crystalLights.length){
      for(var cli=0;cli<S.crystalLights.length;cli++){
        var cl2=S.crystalLights[cli];
        cl2.light.intensity=cl2.base*(0.75+0.35*Math.sin(now*cl2.speed+cl2.phase));
      }
    }
    // Water drips: particles fall from ceiling height and reset when they land
    if(S.waterDrips&&S.mineType==='gem'){
      var wd=S.waterDrips, wdp=wd.pos;
      for(var wdi=0;wdi<wd.N;wdi++){ wdp[wdi*3+1]-=wd.vel[wdi]*dt; if(wdp[wdi*3+1]<0.02) wdp[wdi*3+1]=wd.y0[wdi]; }
      wd.pts.geometry.attributes.position.needsUpdate=true;
    }
    // Water pool ripple: emissive intensity + opacity pulse
    if(S.waterPools&&S.mineType==='gem'){
      for(var wpi=0;wpi<S.waterPools.length;wpi++){
        var wp2=S.waterPools[wpi];
        wp2.mat.emissiveIntensity=0.32+0.22*Math.sin(now*wp2.speed+wp2.phase);
        wp2.mat.opacity=0.42+0.12*Math.sin(now*wp2.speed*1.35+wp2.phase+1.1);
        wp2.mat.needsUpdate=true;
      }
    }
    if(S.viewmodel){
      S.bobT+=(moving?9:2.2)*dt;
      if(S.swing>0) S.swing=Math.max(0,S.swing-dt*3.2);
      var sw=(S.swing>0?Math.sin((1-S.swing)*Math.PI):0);
      S.viewmodel.position.set(0.42,-0.46+Math.sin(S.bobT)*(moving?0.02:0.008),-0.66);
      S.viewmodel.rotation.set(-0.32-sw*0.85,-0.26,0.14+sw*0.1);
    }
    _reconcileWorkers(now);
    // the bank line keeps only workers still on their way to the teller (finished ones step out, the line moves up)
    if(S._bankQ && S._bankQ.length){ var BQS={toBank:1,deposit:1}, BJS={toBankFetch:1,toBankDeposit:1};
      S._bankQ=S._bankQ.filter(function(q){ var Wq=S.workerNpcs[q]; var keep=!!(Wq && ((Wq.ai && BQS[Wq.ai.state]) || (Wq.jai && BJS[Wq.jai.state]))); if(!keep && Wq) Wq._inQueue=false; return keep; }); }
    var workerFx={mine:0,facet:0,jewelry:0,drill:0,sluice:0,winch:0};
    // which workers crew the drills this frame, and which drill each one works
    (function(){ var hands=[], dep=S.drill>0 && _allMinesDepleted(); S._drillHands=S._drillHands||{};
      for(var q=0;q<S.workerNpcs.length;q++){ var rl=workerRoleByIndex(q), h=rl==='drill' || (dep && (rl==='mine' || (rl==='jeweler' && _workerTaskFor('jeweler',q,now)==='idle'))); S._drillHands[q]=h; if(h) hands.push(q); }
      _planDrillMap(hands); })();
    for(var wi2=0;wi2<S.workerNpcs.length;wi2++){ var W=S.workerNpcs[wi2]; W.t-=dt; var role=workerRoleByIndex(wi2), badge=_ensureWorkerBadge(W);
      if(S.houseJob && _builderTick(W,wi2,dt,now)) continue;
      if(_backOverTracks(W,dt,now)) continue;
      // Every mine on the plot worked out → miners and spare jewelers crew the drill. The drill never
      // runs dry, so a fully mined plot keeps a steady base income (and keeps its value).
      var drillHand = !!S._drillHands[wi2];
      if(drillHand && S.mineType==='sand'){
        if(W.aiKind!=='drill'){ W.ai=null; W.aiKind='drill'; W.g.visible=true; if(role!=='drill' && S.buildings && S.buildings.portal && !W._surfaced){ var sp3=_bLocal(S.buildings.portal,0,1.6); W.g.position.x=sp3.x; W.g.position.z=sp3.z; W._surfaced=true; } }
        _drillWorkerAiTick(W,wi2,dt,now); if(workerFx.drill!=null) workerFx.drill++; continue; }
      if(W.aiKind==='drill'){ W.ai=null; W.aiKind=null; W._surfaced=false; }
      // Miner workers run the full visible economy loop (dig → bank → rest) in the sand camp
      if(role==='mine' && S.mineType==='sand'){ _workerAiTick(W,wi2,dt,now); continue; }
      // (Ryan 2026-10-16) a jeweler with nothing to cut or set goes and mines like a miner (and crews a drill once the mines
      // are worked out — handled above); he comes back to the wheel/bench as soon as there's work and his satchel is empty
      if(role==='jeweler' && S.mineType==='sand' && !_jewelerHasWork(W,wi2)){ W.jai=null; W.task='mine'; _workerAiTick(W,wi2,dt,now); continue; }
      if(role==='jeweler' && S.mineType==='sand' && W.ai && (W.ai.carry||0)>0){ _workerAiTick(W,wi2,dt,now); continue; }   // bank the ore first
      if(role==='jeweler' && S.mineType==='sand'){ var seatJ=0; for(var q2=0;q2<wi2;q2++) if(workerRoleByIndex(q2)==='jeweler') seatJ++;
        if(seatJ<JEWELER_SEATS){ W.task='jewelry'; _jewelerAiTick(W,wi2,seatJ,dt,now); var jst=W.jai&&W.jai.state; if(jst==='cutting') workerFx.facet++; else if(jst==='setting') workerFx.jewelry++; continue; } }
      if(W.t<=0||W.role!==role){ var sp2=workerTarget(role,wi2); W.tx=sp2.x; W.tz=sp2.z; W.task=sp2.task||'idle'; W.face=sp2.face||0; W.t=(role==='idle'?(6+Math.random()*8):(2.4+Math.random()*3.2)); if(W.role!==role){ W.shiftProduced=0; if(badge){ badge.visible=false; setLiveLabel(badge,''); } } W.role=role; }
      var wdx=W.tx-W.g.position.x, wdz=W.tz-W.g.position.z, wd=Math.hypot(wdx,wdz), workerMoving=wd>0.08;
      if(workerMoving){ var ws=Math.min(wd,dt*1.1); W.g.position.x+=wdx/wd*ws; W.g.position.z+=wdz/wd*ws; W.g.rotation.y=Math.atan2(wdx,wdz); W.actionPulse=0; }
      else { W.g.rotation.y += (W.face-W.g.rotation.y)*Math.min(1,dt*4.2); }
      W.g.position.y=terrainHeightAt(W.g.position.x,W.g.position.z);
      if(!workerMoving && _taskHasLiveMotion(W.task||'idle')){
        W.actionPulse=Math.max(0,(W.actionPulse||0)-dt*1.35);
        W.actionCooldown=Math.max(0,(W.actionCooldown||0)-dt);
        if((W.actionPulse||0)<=0.02 && (W.actionCooldown||0)<=0){
          W.actionPulse=0.8+Math.random()*0.35;
          W.actionCooldown=1.4+Math.random()*2.1;
        }
      } else {
        W.actionPulse=0;
        W.actionCooldown=Math.max(0,(W.actionCooldown||0)-dt);
      }
      if(workerFx[W.task]!=null) workerFx[W.task]++;
      // Underground: once at the mine entrance the jeweler goes in (out of sight) and digs there
      var underground=(W.task==='rockmine'||W.task==='crystal');
      if(underground && !workerMoving){
        W.g.visible=false;
        W.undergroundT=(W.undergroundT||0)+dt;
        if(W.undergroundT>=40){ W.undergroundT=0;
          if(Math.random()<0.45){
            var uid2, pool=W.task==='crystal'?GEM_MINE_RAW_IDS:['silver','silver','goldflk','goldflk','goldnug'];
            uid2=pool[Math.floor(Math.random()*pool.length)];
            var um=CATALOG[uid2];
            if(um){ S.vault[uid2]=(S.vault[uid2]||0)+1;
              if(W.task==='crystal') S.gemReserve=Math.max(0,(S.gemReserve||0)-1); else S.rockReserve=Math.max(0,(S.rockReserve||0)-1);
              S.hud.msg((W.task==='crystal'?'💎 ':'⛏️ ')+'Jeweler '+(wi2+1)+' came up from the '+(W.task==='crystal'?'crystal cavern':'rock mine')+' with '+(um.emoji||'')+' '+um.name+' — in the bank vault'); persist(); }
          } }
      } else if(!W.g.visible && W.role!=='mine'){ W.g.visible=true; }
      // A jeweler with nothing to cut or set digs in the pit for the stones they need
      if(W.task==='prospect' && !workerMoving && (S.reserve||0)>0){
        W.prospectT=(W.prospectT||0)+dt;
        if(W.prospectT>=40){ W.prospectT=0;
          if(Math.random()<0.4){ var gid=ROUGH_GEM_IDS[Math.floor(Math.random()*ROUGH_GEM_IDS.length)], gm=CATALOG[gid];
            if(gm){ S.vault[gid]=(S.vault[gid]||0)+1; S.reserve=Math.max(0,(S.reserve||0)-1); S.hud.msg('💎 Jeweler '+(wi2+1)+' dug up a rough '+gm.name+' for the workshop — it\'s in the bank vault'); persist(); } }
        } }
      _animateRig(W.g.userData&&W.g.userData.rig, W.task||'idle', now, dt, workerMoving, W);
      if(badge){
        var prodRate=_workerProductionRate(W);
        if(W.task!=='idle' && (prodRate>0 || (W.shiftProduced||0)>0)){
          W.shiftProduced=(W.shiftProduced||0)+(prodRate>0?prodRate*dt:0);
          badge.visible=true;
          setLiveLabel(badge,_workerProductionText(W));
        } else {
          badge.visible=false;
          setLiveLabel(badge,'');
        }
      }
    }
    for(var ti=0;ti<S.trees.length;ti++){ var T=S.trees[ti]; if(T.userData.stump&&Date.now()>T.userData.regrowAt){ T.userData.stump=false; T.userData.wood=3; var sc2=0.85+Math.random()*0.45; T.scale.set(sc2,sc2,sc2); } }
    if(!S._treeCheckAt || now-S._treeCheckAt>5000){ S._treeCheckAt=now; try{ _relocateBlockedTrees(); }catch(_){} }
    for(var si=S.saplings.length-1;si>=0;si--){ var SP=S.saplings[si]; SP.userData.growT-=dt;
      var gr=1-Math.max(0,SP.userData.growT)/SP.userData.maxT; var scl=0.4+gr*0.6; SP.scale.set(scl,scl,scl);
      if(SP.userData.growT<=0){ S.scene.remove(SP); S.saplings.splice(si,1); S.trees.push(treeMesh(S.scene,SP.position.x,SP.position.z)); } }
    if(S.tumbleweed){ var tw=S.tumbleweed; tw.position.x+=dt*2.6; tw.rotation.z-=dt*3.4; tw.position.y=0.42+Math.abs(Math.sin(now*0.004))*0.16;
      if(tw.position.x>55){ tw.position.x=-55; tw.position.z=(Math.random()-0.5)*30; } }
    if(S.clouds){ for(var ci=0;ci<S.clouds.length;ci++){ var cl=S.clouds[ci]; cl.position.x+=dt*(0.5+ci*0.12); if(cl.position.x>130) cl.position.x=-130; } }
    if(S.washJob && wallNow>=S.washJob.readyAt){ var wj=S.washJob; S.washJob=null; finishWashJob(wj);
      addXp(Math.max(1,Math.round(wj.count/2))); persist(); S.hud.refresh();
      S.hud.msg('🧺 Washing done — '+wj.count+' gold/silver ore cleaned for the furnace!'); }
    if(S.smeltJobs && S.smeltJobs.length) _finishDueSmelts(wallNow);
    if(S.trainJob){ var tj=S.trainJob, remT=tj.returnAt-wallNow, elT=tj.total-remT;
      // (Ryan 2026-10-16) the train always travels at the same speed (~40 s each way); a longer hire just means it waits
      // longer out of sight past the hills
      var trv=Math.min(40000, tj.total*0.45);
      if(S.locoMesh){ var ph=(elT<trv)?(elT/trv):((remT<trv)?Math.max(0,remT/trv):1);
        ph=ph*ph*(3-2*ph);   // ease in/out: the train pulls away and slows into the station
        // the train steams out along the line, past the hills and out of sight, and comes back with the worker
        S.locoMesh.position.x=-ph*62; S.locoMesh.visible=S.locoMesh.position.x>-54; if(S.locoWheels){ var wr=S.locoMesh.position.x/0.42; for(var lw=0;lw<S.locoWheels.length;lw++) S.locoWheels[lw].rotation.z=wr; } }
      if(remT<=0){ finishTrainJob(); } }
    var cartTripActive = !!(S.cartTripAt && wallNow<S.cartTripAt);
    var sluiceActive = (workerFx.sluice||0)>0 && S.sluice && S.fuel>0;
    var drillCycle = _drillCycleOf(0);
    var drillActive = (workerFx.drill||0)>0 && S.drill>0 && (S.cond.drill||100)>25 && (!drillCycle || drillCycle.active!==false);
    try{ _jewelerProduce(dt); }catch(e){}
    try{ if(S.mineType==='sand') _autoStaff(dt); }catch(e){ console.warn('[camp] staffing', e); }
    var facetActive = (workerFx.facet||0)>0 && (S.facet||S.gemBot) && (!!S.facetJob || _jewelerSupply().rough>0);
    var jewelryActive = (workerFx.jewelry||0)>0 && S.jewelryTable && (function(){ var su=_jewelerSupply(); return su.cut>0 && su.bars>0; })();
    if(S.pumpWheel && S.sluice && S.fuel>0 && sluiceActive){ S.pumpWheel.rotation.x += dt * 9; }
    if(S.sluiceFlow){ S.sluiceFlow.visible=!!sluiceActive; S.sluiceFlow.material.opacity=sluiceActive?(0.45+Math.sin(now*0.01)*0.2):0.08; }
    if(S.sluiceJars){ var fillF=Math.min(1,(S.washedCount||0)/30); S.sluiceJars.children.forEach(function(ch,ci){ if(ci%2===1){ ch.scale.y=Math.max(0.2,0.35+fillF*1.2); ch.position.y=0.07+ch.scale.y*0.08; } }); }
    // Cart trip completion — deposit load to ore pile when timer expires
    if(S.cartTripAt && wallNow>=S.cartTripAt && countMap(S.cartLoad)>0){
      var _cartCount=countMap(S.cartLoad);
      Object.keys(S.cartLoad).forEach(function(id){ S.cartPile[id]=(S.cartPile[id]||0)+S.cartLoad[id]; delete S.cartLoad[id]; });
      S.cartTripAt=null; S.cartTripStartAt=null; persist(); S.hud.refresh();
      S.hud.msg('🪨 Cart delivered '+_cartCount+' items to the ore pile — go collect them!'); }
    if(S.sandFX) S.sandFX.update(dt, terrainHeightAt);
    if(S._sheave) S._sheave.rotation.x+=dt*0.9;
    for(var di=S.dusts.length-1;di>=0;di--){ var D=S.dusts[di]; D.life-=dt; if(D.life<=0){ S.scene.remove(D.pts); S.dusts.splice(di,1); continue; } var pp=D.pts.geometry.attributes.position; for(var pj=0;pj<D.vel.length;pj++){ pp.setXYZ(pj, pp.getX(pj)+D.vel[pj][0]*dt, pp.getY(pj)+D.vel[pj][1]*dt, pp.getZ(pj)+D.vel[pj][2]*dt); D.vel[pj][1]-=2.2*dt; } pp.needsUpdate=true; D.pts.material.opacity=Math.max(0,D.life/D.max); }
    // Rubble chunk physics — fly toward camera then arc down under gravity
    if(S.rubbles){ for(var ri2=S.rubbles.length-1;ri2>=0;ri2--){ var R=S.rubbles[ri2]; R.life-=dt; if(R.life<=0){ S.scene.remove(R.m); S.rubbles.splice(ri2,1); continue; } R.m.position.x+=R.vx*dt; R.m.position.y+=R.vy*dt; R.m.position.z+=R.vz*dt; R.vy-=9.8*dt; R.m.rotation.x+=R.vx*dt*4; R.m.rotation.z+=R.vz*dt*4; } }
    for(var ni=0;ni<S.npcs.length;ni++){ var N=S.npcs[ni]; _animateRig(N.g.userData&&N.g.userData.rig, N.task||'idle', now, dt, false, {phase:N.ph||0}); }
    if(S.drillBit&&S.drill>0){
      if(drillActive){ S.drillBit.rotation.y+=dt*6.2*((S.cond.drill||100)/100); }
      var bitHome=(S.drillBit.userData&&typeof S.drillBit.userData.homeY==='number')?S.drillBit.userData.homeY:0.9;
      var targetDepth=(drillCycle&&typeof drillCycle.bitDepth==='number')?drillCycle.bitDepth:0;
      var targetBitY=bitHome-targetDepth;
      S.drillBit.position.y += (targetBitY-S.drillBit.position.y)*Math.min(1,dt*4.2);
      // the rod runs from the drive head (y≈3.0) down to the top of the bit, so it lowers with the spinning bit — no gap
      var fitShaft=function(sh,bit){ if(!sh||!bit) return; var top=3.0, bot=bit.position.y+0.4, L=Math.max(0.2,top-bot); sh.scale.y=L/2.2; sh.position.y=(top+bot)/2; };
      fitShaft(S.drillShaft,S.drillBit);
      (S._extraDrills||[]).forEach(function(xd,n){ if(!xd) return; if(!xd._bit){ xd._bit=xd.getObjectByName('drillBit'); xd._shaft=xd.getObjectByName('drillShaft'); xd._lever=xd.getObjectByName('drillLever'); } if(!xd._bit) return;
        var cy=_drillCycleOf(n), crewed=((S._drillLoad&&S._drillLoad[n])||0)>0 && cy.active!==false && cy.phase!=='home';   // each drill runs on its own crew's cycle
        var hy=(xd._bit.userData&&typeof xd._bit.userData.homeY==='number')?xd._bit.userData.homeY:0.9;
        if(crewed && (S.cond.drill||100)>25) xd._bit.rotation.y+=dt*6.2*((S.cond.drill||100)/100);
        xd._bit.position.y += ((hy-(cy.bitDepth||0))-xd._bit.position.y)*Math.min(1,dt*4.2); fitShaft(xd._shaft,xd._bit);
        if(xd._lever) xd._lever.rotation.z += ((typeof cy.leverZ==='number'?cy.leverZ:-0.5)-xd._lever.rotation.z)*Math.min(1,dt*4.8); });
    }
    if(S.drillLever){
      var targetLever=(drillCycle&&typeof drillCycle.leverZ==='number')?drillCycle.leverZ:(drillActive?(-0.5+Math.sin(now*0.005)*0.18):-0.5);
      S.drillLever.rotation.z += (targetLever-S.drillLever.rotation.z)*Math.min(1,dt*4.8);
    }
    var _fp=_facetPhase(now);
    if(S.facetWheel&&S.facet&&facetActive){ S.facetWheel.rotation.y+=dt*9; }
    if(S.facetMast){ var mY=(S.facetMastBaseY||0.98)+(facetActive?_fp.lift*0.16:0); S.facetMast.position.y+=(mY-S.facetMast.position.y)*Math.min(1,dt*6); }
    if(S.facetQuill){ var qY=facetActive?_fp.sweep*0.32:0; S.facetQuill.rotation.y+=(qY-S.facetQuill.rotation.y)*Math.min(1,dt*8); }
    if(S.facetMastGem){ S.facetMastGem.material.emissiveIntensity=facetActive?(0.55+Math.sin(now*0.02)*0.2):0.14; }
    if(S.facetContactGlow){ S.facetContactGlow.visible=facetActive; S.facetContactGlow.material.opacity=facetActive?(0.28+Math.sin(now*0.016)*0.18):0.04; }
    if(S.jewelrySetGlow){ S.jewelrySetGlow.visible=jewelryActive; S.jewelrySetGlow.material.opacity=jewelryActive?(0.35+Math.sin(now*0.015)*0.2):0.04; }
    if(S.winchLever){ S.winchLever.rotation.z=cartTripActive?(-0.62+Math.sin(now*0.011)*0.32):(S.winchLever.rotation.z+(-0.62-S.winchLever.rotation.z)*Math.min(1,dt*5)); }
    if(S.gemBotLap&&S.gemBot){ S.gemBotLap.rotation.y+=dt*9; }
    if(S.gemBotLite&&S.gemBot&&global.TMGemBot&&global.TMGemBot.driveBot){ var gbOn=(workerFx.facet||0)>0;
      // a full cut, one step after another, like the factory's bots: preform → pavilion → crown → polish
      var GBS=['preform','pavilion cut','crown cut','polish'], gbStage=GBS[Math.floor(now/45000)%GBS.length];
      try{ global.TMGemBot.driveBot(S.gemBotLite, gbOn?{state:'running',anim:gbStage}:null, dt*1000); }catch(_){ } }
    if(S.campFlame){ S.campFlame.scale.y=1+Math.sin(now*0.02)*0.15; S.campFlame.rotation.y+=dt*2; }
    if(S.campFire&&K()) K().fireTick(S.campFire, now);
    if(S.smokeFX){
      if(S.furnaceSmoke){ S.furnaceSmoke.on=!!S.furnaceBuilt; S.furnaceSmoke.rate=_furnaceBusy(0)?4:1.4; }
      if(S.extraFurnaceSmoke){ for(var xs=0;xs<S.extraFurnaceSmoke.length;xs++){ S.extraFurnaceSmoke[xs].on=true; S.extraFurnaceSmoke[xs].rate=_furnaceBusy(xs+1)?3.5:1.1; } }
      if(S.drillSmoke) S.drillSmoke.rate=drillActive?3.2:0;
      if(S.trainJob&&S.locoMesh&&S.locoSmoke){ if(!S.locoSmokeE) S.locoSmokeE=S.smokeFX.emitter(0,0,0,{rate:6,size:0.7,grow:3.5,life:4,color:0x6e6a66,opacity:0.55}); var sw=S.locoSmoke.clone(); S.locoMesh.children[0].localToWorld(sw); S.locoSmokeE.x=sw.x; S.locoSmokeE.y=sw.y; S.locoSmokeE.z=sw.z; S.locoSmokeE.on=true; }
      else if(S.locoSmokeE) S.locoSmokeE.on=false;
      S.smokeFX.update(dt);
    }
    if(S.furnaceGlow) S.furnaceGlow.opacity=S.furnaceBuilt?((_furnaceBusy(0)?0.55:0.22)+Math.sin(now*0.013)*0.12):0;
    if(S.furnaceFlames){ var hot=_anySmelting()?1:0.45;
      for(var ff=0;ff<S.furnaceFlames.length;ff++){ var fz=S.furnaceFlames[ff]; fz.visible=!!S.furnaceBuilt;
        var fk=0.75+0.35*Math.sin(now*0.017+fz.userData.ph)+0.15*Math.sin(now*0.041+fz.userData.ph*2);
        fz.scale.set(0.8+0.25*Math.sin(now*0.023+fz.userData.ph), fk*hot*1.4, 0.8+0.25*Math.cos(now*0.019+fz.userData.ph)); fz.position.y=0.15+fz.userData.base*fk*hot*0.7; } }
    if(S.furnaceCoal) S.furnaceCoal.emissiveIntensity=S.furnaceBuilt?((_furnaceBusy(0)?0.9:0.35)+Math.sin(now*0.007)*0.15):0;
    if(S.drillFly&&drillActive) S.drillFly.rotation.z+=dt*5;
    if(S.rigBand&&S.oilRig>0) S.rigBand.rotation.z+=dt*1.6;
    _dayNightTick(now,dt);
    if(S.cartMesh){
      if(cartTripActive && S.cartTripStartAt!=null){
        var tripP=Math.min(1,Math.max(0,(wallNow-S.cartTripStartAt)/Math.max(1,S.cartTripAt-S.cartTripStartAt)));
        S.cartMesh.position.z=S.cartBase.z+(1-tripP)*12;
      }
      else { S.cartMesh.position.z += ((S.cartBase.z+12)-S.cartMesh.position.z)*Math.min(1,dt*2); }
    }
    var deepF=Math.min(1,Math.max(0,(-p.y-3)/4));
    if(S.hemi) S.hemi.intensity=0.5-deepF*0.4;
    var lampOn=S.lantern&&S.oil>0&&deepF>0.05;
    if(lampOn){
      S.oil=Math.max(0,S.oil-dt/60);
      // Low oil flicker: when oil < 0.5 flicker the lamp
      var oilLow=S.oil<0.5;
      var flicker=oilLow?(Math.random()<0.04?0:1):1;
      var baseIntensity=oilLow?0.68:1.25;
      var lampIntensity=flicker*(baseIntensity+Math.sin(now*0.022)*0.18);
      var beamBase=oilLow?1.15:2.2;
      var beamIntensity=flicker*(beamBase+Math.sin(now*0.018)*0.2);
      if(S.lamp) S.lamp.intensity=lampIntensity;
      if(S.lampFill) S.lampFill.intensity=flicker*(oilLow?0.26:0.72);
      if(S.lampBeam) S.lampBeam.intensity=beamIntensity;
      if(S.oil<=0.3&&now-(S._oilLowAt||0)>12000){ S._oilLowAt=now; S.hud.msg('🕯️ Lamp oil almost gone — refill at the General Store!'); }
      if(S.oil<=0){ if(S.lamp) S.lamp.intensity=0; if(S.lampFill) S.lampFill.intensity=0; if(S.lampBeam) S.lampBeam.intensity=0; }
    } else {
      if(S.lamp) S.lamp.intensity=0;
      if(S.lampFill) S.lampFill.intensity=0;
      if(S.lampBeam) S.lampBeam.intensity=0;
    }
    if(deepF>0.4&&!lampOn&&now-(S._darkMsgAt||0)>8000){ S._darkMsgAt=now; S.hud.msg('🕯️ Too dark to see — you need a lit lantern filled with oil (General Store)'); }
    // Stamina does NOT regenerate for free — it is bought with Energy
    // (merchant rest), which players earn by selling or buy as Energy.
    // SAFETY NET: exhausted AND broke → the campfire slowly restores up to
    // 40% stamina so nobody is ever soft-locked out of the economy.
    if(!S._campRest && S.stamina<3 && playerEnergy()<10){ S._campRest=true; S.hud.msg('🏕️ Out of ⚡ and exhausted — resting by the campfire (slow)… sell ore or top up Energy for a full rest'); }
    if(S._campRest){
      S.stamina=Math.min(S.staminaMax*0.4, S.stamina+2.2*dt);
      if(S.campFireLight) S.campFireLight.intensity=1.0+Math.sin(now*0.012)*0.35;
      if(S.stamina>=S.staminaMax*0.4){ S._campRest=false; S.hud.msg('🏕️ Rested enough to work — dig, sell, and buy a proper rest'); }
    } else if(S.stamina<=0 && !S._restHint){ S._restHint=true; S.hud.msg('💪 Exhausted — buy a full rest at the 💰 Merchant (⚡10)'); }
    if(S.stamina>0) S._restHint=false;
    // Campfire: standing by the fire slowly restores stamina (free, so nobody gets stuck without Energy)
    if(S.mineType==='sand' && S.miner){
      var fdx=S.miner.position.x+2.6, fdz=S.miner.position.z-(S.gridInfo?S.gridInfo.half+3.2:8.8);
      var _atFire=fdx*fdx+fdz*fdz<3.2*3.2 && S.stamina<S.staminaMax;
      // green energy orbs rise from the fire and flow into the player while they rest
      if(S.campSparks) S.campSparks.update(dt, _atFire, {x:S.miner.position.x, y:1.7, z:S.miner.position.z}, now);
      if(_atFire){ S.stamina=Math.min(S.staminaMax, S.stamina+4*dt);
        if(!S._fireMsg){ S._fireMsg=true; S.hud.msg('🔥 Warming up by the campfire — stamina slowly recovering'); } if(Math.floor(now/400)!==S._fireTick){ S._fireTick=Math.floor(now/400); S.hud.refresh(); } }
      else S._fireMsg=false;
    }
    // Clay seams grow with the sand pit's progress (collectable at full size)
    if(S.clayNodes&&S.reserveInitTotal&&Math.floor(now/1000)!==S._clayTick){ S._clayTick=Math.floor(now/1000);
      var sandInit=S.sandReserveInit||S.reserve||1, prog=Math.max(0,Math.min(1,1-(S.reserve||0)/sandInit));
      S.clayNodes.forEach(function(cn,ci){ if(!cn.userData.seam) return; var gr=cn.userData.regrowFrom!=null ? Math.max(0,Math.min(1,(cn.userData.regrowFrom-(S.reserve||0))/40)) : Math.max(0.15,Math.min(1,prog*1.4-ci*0.06)); cn.userData.growth=gr>=0.99?1:gr; cn.scale.setScalar(0.25+0.75*gr); cn.position.y=0.34*(0.25+0.75*gr); }); }
    S.nuggets.forEach(function(n){ n.rotation.y+=n.userData.spin; n.position.y=n.userData.baseY+Math.sin((now-n.userData.born)*0.004)*0.06; n.material.emissiveIntensity=0.25+Math.sin((now-n.userData.born)*0.006)*0.18; });
    if(S.rigBeam&&S.oilRig>0) S.rigBeam.rotation.z=Math.sin(now*0.0035)*0.24;
    if(S.furnaceLight) S.furnaceLight.intensity=S.furnaceBuilt?(1.1+Math.sin(now*0.01)*0.35):0;
    if(S.houseJob && Date.now()>=S.houseJob.readyAt) _finishHouse();
    // furnace doors swing shut while a batch of bars is smelting, and open again when it's done
    (function(){ var list=[S.furnaceBody].concat((S.extraFurnaces||[]));
      list.forEach(function(fbx,fi){ if(!fbx) return; var want=_furnaceBusy(fi)?0:-1.75; var dp=fbx._door||(fbx._door=fbx.getObjectByName('furnaceDoor')); if(dp) dp.rotation.y+=(want-dp.rotation.y)*Math.min(1,dt*3); }); })();
    // Hybrid all-terrain drone animation (sand mine only)
    if(S._droneMesh) _hybridDroneTick(now, dt);
    // Mine drone fleet tick (all mine types)
    if(S._droneFleet && S._droneFleet.length > 0) _mineDroneFleetTick(now, dt);
    renderJobClocks();
    var near=null,nd=25;
    Object.keys(S.buildings).forEach(function(k){ var g=S.buildings[k]; if(!g)return;
      var I=g.userData.foot&&g.userData.foot.interior;
      if(I){ var cp=_bLocal(g,I.counter.x,I.counter.z), cdx=cp.x-p.x, cdz=cp.z-p.z, cd=cdx*cdx+cdz*cdz; if(cd<1.7*1.7&&cd<nd){ near=g.userData.kind; nd=cd; } return; }   // served at the counter
      var dx=g.position.x-p.x,dz=g.position.z-p.z,d=dx*dx+dz*dz; if(d<nd&&d<20){ near=g.userData.kind; nd=d; S._nearDrillIdx=near==='drill'?(g.userData.drillIdx||0):null; } });
    // a gentle nudge when standing at a walk-in door
    if(!near && S.mineType==='sand'){ ['store','bank','merchant'].forEach(function(k){ var g=S.buildings[k], I=g&&g.userData.foot&&g.userData.foot.interior; if(!I) return; var dp=_bLocal(g,0,I.hd+1.6); if((dp.x-p.x)*(dp.x-p.x)+(dp.z-p.z)*(dp.z-p.z)<2.2*2.2 && S._doorHint!==k){ S._doorHint=k; S.hud.msg('🚪 Step inside the '+I.name+' — the counter is at the back'); } }); }
    if(near!==S.nearBuilding){ S.nearBuilding=near;
      if(near){ var labels={merchant:'💰',store:'🛒',bank:'🏦',furnace:'🔥',train:'🚂',oilrig:'🛢️',portal:'⛰️',gemportal:'💎',factoryportal:'🏭',drill:'🛠️',well:'🪣',sluice:'🧺',facet:'💠',jewelry:'💍',orePile:'🪨',gemwarehouse:'💎',cavebuyer:'💀',caveenergy:'⚡',helipad:'🚁'}; S.el.action.textContent=labels[near]||'Open'; S.el.action.style.display='block';
        if(!S.greeted[near]){ S.greeted[near]=1; var tips={merchant:'💰 Ore Buyer: "Bring me raw ore, partner — I pay live prices!"',store:'🛒 Storekeeper: "Shovels, ropes, lanterns, oil — everything a miner needs."',bank:'🏦 Teller: "Smelted bars fetch twice the ore price here — and I buy cut gems and jewelry too."',furnace:'🔥 Smelt ore into bars — wash gold/silver at the sluice first.',train:'🚂 Conductor: "My workers dig while you sleep."',oilrig:'🛢️ Passive Energy, day and night.',factoryportal:'🏭 Gem Bot Factory tunnel — walk in to teleport to your 3D print farm and Gem Bot hall.',portal:'⛰️ The mountain rock mine — higher-tier gems for deep diggers. Load the cart to haul ore out.',gemportal:'💎 Crystal Cavern — members-only gem mine. Rich in emeralds, rubies & diamonds!',drill:'🛠️ An automated drill needs 10 metal bars.',jewelry:'💍 Jewelry Table: set cut gems into gold or silver settings — sell the finished pieces at the Bank!',orePile:'🪨 Ore Pile: ore the cart hauled from the mine. Collect it here!',gemwarehouse:'💎 Gem Warehouse — buy Gem Bots, hire workers, and produce cut stones around the clock!',cavebuyer:'💀 Ore Buyer: "Been down here longer than most, partner. Sell me your haul — I pay the same live prices as topside."',caveenergy:'⚡ A raw Energy vein burns blue here — top up your Energy without leaving the mine.',helipad:S.helipadOwned?'🚁 Helipad: Deploy and manage your rover drone and mine fleet here.':'🚁 Helipad (locked) — ⚡250 Energy to unlock the tank-tread rover drone and drone command center.'}; if(tips[near]) S.hud.msg(tips[near]); } }
      else { S.el.action.style.display='none'; }
    }
    var _fp=S.buildings&&S.buildings.factoryportal; if(_fp&&_fp.userData.rings){ var _tt=performance.now()/1000; _fp.userData.rings.forEach(function(r,i){ r.material.color.setHSL(0.53,1,0.45+0.25*Math.max(0,Math.sin(_tt*3-i*0.9))); }); if(_fp.userData.merlin&&global.TMFactory3D) global.TMFactory3D.animMerlin(_fp.userData.merlin,_tt*1000); }
    _cullFar(); _oceanTick(performance.now());
    _perfGuard(now);
    S.renderer.render(S.scene,S.camera);
    _updateMinimap();
  }
  /* (Ryan 2026-10-20) lag guard: on phones the shadow map is redrawn 5×/s instead of every frame (it was the biggest
     per-frame cost with 20+ workers walking about), and if the camp still runs slow for a few seconds the shadows and
     resolution step down once so the game stays smooth. */
  function _perfGuard(now){
    if(S.upgrades) global.__tmCampUpgrades=S.upgrades;   // the Gem Bot factory (opened on top of the camp) uses the same boots
    var R=S.renderer; if(!R) return;
    if(S._mobile && R.shadowMap.enabled){ R.shadowMap.autoUpdate=false; if(!S._shAt||now-S._shAt>200){ S._shAt=now; R.shadowMap.needsUpdate=true; } }
    var P=S._perf||(S._perf={n:0,sum:0,t0:now,last:now,stepped:0}); var ft=now-P.last; P.last=now; if(ft>0&&ft<1000){ P.sum+=ft; P.n++; }
    if(now-P.t0<4000) return;
    var avg=P.n?P.sum/P.n:0; P.n=0; P.sum=0; P.t0=now;
    if(avg>48 && P.stepped<2){ P.stepped++;
      if(P.stepped===1 && R.shadowMap.enabled){ R.shadowMap.enabled=false; S.scene.traverse(function(o){ if(o.material){ (Array.isArray(o.material)?o.material:[o.material]).forEach(function(m){ m.needsUpdate=true; }); } }); }
      else { try{ R.setPixelRatio(Math.max(0.7,(R.getPixelRatio()||1)*0.8)); R.setSize(S.overlay.clientWidth,S.overlay.clientHeight); }catch(_){} }
      try{ S.hud.msg('⚙️ Smoothing things out — lowered graphics a notch for this device'); }catch(_){}
    }
  }
  /* Lazy view: things out of range aren't drawn. Underground (rock mine, crystal cavern) and on phones
     every object farther than the fog line is hidden — the tunnels beyond the next bends cost nothing. */
  /* ── Seafloor mining station: an ocean plot's camp sits on the sea bed ─────────────
     Deep-water light and fog, sand seabed, swaying kelp, coral, rising bubbles and moving caustic light.
     The same digging / processing works here — it's the Ocean Dredge's seabed operation. */
  function _oceanize(){
    var THREE=S.THREE, sc=S.scene, R=46; S._ocean={ bubbles:[], kelp:[] };
    // deep water outside, clear air inside the dome
    sc.background=new THREE.Color(0x0a3448); S.renderer.setClearColor(0x0a3448,1); sc.fog=new THREE.Fog(0x0d4560,30,120);
    [S.skyDome,S.sunDisc,S.sunHalo,S.moon,S.stars].forEach(function(o){ if(o) o.visible=false; });
    if(S.hemi){ S.hemi.color.setHex(0x9fdcf0); S.hemi.groundColor.setHex(0x1a3a44); S.hemi.intensity=0.6; }
    if(S.sun){ S.sun.color.setHex(0xbff0ff); S.sun.intensity=0.95; }
    sc.traverse(function(o){ if(o.isMesh && o.material && o.material.map && o.position.y<0.1 && o.geometry && o.geometry.type==='ShapeGeometry'){ o.material.color&&o.material.color.setHex(0xc4d4c8); } });
    // ── the glass dome over the station ──
    var dome=new THREE.Mesh(new THREE.SphereGeometry(R,48,24,0,Math.PI*2,0,Math.PI/2), new THREE.MeshStandardMaterial({color:0xaee8ff,transparent:true,opacity:0.13,roughness:0.05,metalness:0.1,side:THREE.DoubleSide,depthWrite:false}));
    dome.renderOrder=5; dome.userData.noCull=true; sc.add(dome);
    var frame=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(R,2)), new THREE.LineBasicMaterial({color:0xcfe9f5,transparent:true,opacity:0.28}));
    frame.userData.noCull=true; sc.add(frame);
    var clip=new THREE.Mesh(new THREE.BoxGeometry(R*2.2,R*1.2,R*2.2), new THREE.MeshBasicMaterial({color:0x0a3448,side:THREE.BackSide}));   // nothing of the frame shows below the floor
    var ring=new THREE.Mesh(new THREE.TorusGeometry(R,0.9,10,96), new THREE.MeshStandardMaterial({color:0x5d6b74,metalness:0.8,roughness:0.35})); ring.rotation.x=Math.PI/2; ring.position.y=0.3; ring.userData.noCull=true; sc.add(ring);
    for(var a0=0;a0<16;a0++){ var an=a0/16*Math.PI*2, rib=new THREE.Mesh(new THREE.TorusGeometry(R,0.18,6,48,Math.PI/2), new THREE.MeshStandardMaterial({color:0x7d8c95,metalness:0.8,roughness:0.4})); rib.rotation.y=an; rib.rotation.z=Math.PI/2; rib.position.y=0; rib.userData.noCull=true; sc.add(rib); }
    for(var lp=0;lp<12;lp++){ var la=lp/12*Math.PI*2, light=new THREE.PointLight(0x9fe8ff,0.6,30,1.6); light.position.set(Math.cos(la)*(R-3),9,Math.sin(la)*(R-3)); sc.add(light); }
    // airlock where the submarine line leaves the dome
    var lock=new THREE.Mesh(new THREE.CylinderGeometry(3.4,3.4,6,20,1,true), new THREE.MeshStandardMaterial({color:0x6c7a83,metalness:0.8,roughness:0.4,side:THREE.DoubleSide})); lock.rotation.z=Math.PI/2; lock.position.set(-R,2.2,0); lock.userData.noCull=true; sc.add(lock);
    // ── the sea outside ──
    var caust=new THREE.PointLight(0x7fe0ff,1.2,90,1.2); caust.position.set(0,30,0); sc.add(caust); S._ocean.caust=caust;
    var kelpM=new THREE.MeshStandardMaterial({color:0x2f6b3a,roughness:0.9,side:THREE.DoubleSide});
    for(var i=0;i<70;i++){ var a=Math.random()*Math.PI*2, r=R+3+Math.random()*40, h=4+Math.random()*9;
      var k=new THREE.Mesh(new THREE.PlaneGeometry(0.7,h,1,6),kelpM); k.position.set(Math.cos(a)*r,h/2,Math.sin(a)*r); k.rotation.y=Math.random()*3; sc.add(k); S._ocean.kelp.push({m:k,ph:Math.random()*6}); }
    var cols=[0xff6f61,0xffb347,0xd16ba5,0x86e3ce,0xf9f871];
    for(var j=0;j<40;j++){ var a2=Math.random()*Math.PI*2, r2=R+2+Math.random()*36, cm=new THREE.MeshStandardMaterial({color:cols[j%cols.length],roughness:0.8});
      var c=new THREE.Mesh(new THREE.IcosahedronGeometry(0.5+Math.random()*1.1,0),cm); c.scale.y=0.6+Math.random()*1.3; c.position.set(Math.cos(a2)*r2,0.3,Math.sin(a2)*r2); sc.add(c); }
    var fishM=new THREE.MeshStandardMaterial({color:0xffc04a,roughness:0.6});
    S._ocean.fish=[]; for(var f=0;f<14;f++){ var fi=new THREE.Mesh(new THREE.ConeGeometry(0.25,0.9,6),fishM); fi.rotation.z=Math.PI/2; fi.userData={r:R+8+Math.random()*20,a:Math.random()*6.3,y:3+Math.random()*12,sp:0.0002+Math.random()*0.0004,noCull:true}; sc.add(fi); S._ocean.fish.push(fi); }
    var bm=new THREE.MeshBasicMaterial({color:0xcff6ff,transparent:true,opacity:0.55});
    for(var b=0;b<90;b++){ var ang=Math.random()*Math.PI*2, rr=R+2+Math.random()*40, bb=new THREE.Mesh(new THREE.SphereGeometry(0.06+Math.random()*0.1,6,6),bm); bb.position.set(Math.cos(ang)*rr,Math.random()*30,Math.sin(ang)*rr); bb.userData.noCull=true; sc.add(bb); S._ocean.bubbles.push(bb); }
    // ── the submarine replaces the train ──
    var tr=S.buildings&&S.buildings.train;
    if(tr){
      tr.children.slice().forEach(function(ch){ if(!ch.isLight) ch.visible=false; });
      var sub=new THREE.Group(), hull=new THREE.MeshStandardMaterial({color:0xf2c230,metalness:0.4,roughness:0.45}), dark=new THREE.MeshStandardMaterial({color:0x2c3338,metalness:0.7,roughness:0.4});
      var body=new THREE.Mesh(new THREE.CylinderGeometry(1.25,1.25,6.5,24),hull); body.rotation.z=Math.PI/2; sub.add(body);
      var nose=new THREE.Mesh(new THREE.SphereGeometry(1.25,24,16),hull); nose.position.x=3.25; sub.add(nose);
      var tail=new THREE.Mesh(new THREE.ConeGeometry(1.25,2.2,24),hull); tail.rotation.z=Math.PI/2; tail.position.x=-4.35; sub.add(tail);
      var tower=new THREE.Mesh(new THREE.BoxGeometry(1.6,1.2,0.9),hull); tower.position.set(0.4,1.6,0); sub.add(tower);
      var peri=new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,1.2,8),dark); peri.position.set(0.6,2.6,0); sub.add(peri);
      var prop=new THREE.Mesh(new THREE.TorusGeometry(0.55,0.08,6,16),dark); prop.rotation.y=Math.PI/2; prop.position.x=-5.4; sub.add(prop); S._ocean.prop=prop;
      for(var pw=0;pw<4;pw++){ var port=new THREE.Mesh(new THREE.CircleGeometry(0.28,16), new THREE.MeshStandardMaterial({color:0x9fe8ff,emissive:0x3fa8d0,emissiveIntensity:0.8})); port.position.set(-1.8+pw*1.3,0.15,1.26); sub.add(port); }
      sub.position.y=1.8; sub.userData.noCull=true; tr.add(sub);
      sc.traverse(function(o){ if(o.isSprite && Math.abs(o.position.x-tr.position.x)<4 && Math.abs(o.position.z-tr.position.z)<4 && o.position.y>2.5) o.visible=false; });
      try{ var sl=label('🚢 SUBMARINE'); sl.position.set(0,5,0); tr.add(sl); }catch(e){}
    }
    try{ var lb=label('🌊 SEAFLOOR MINING STATION'); lb.position.set(0,8,-6); sc.add(lb); }catch(e){}
    S.hud.msg('🌊 Welcome to your seafloor mining station — a glass dome on the sea bed. The 🚢 submarine and its pirate crew keep it supplied.');
  }
  function _oceanTick(t){
    var O=S&&S._ocean; if(!O) return;
    O.bubbles.forEach(function(b){ b.position.y+=0.03+((b.id%5)*0.006); b.position.x+=Math.sin(t*0.002+b.id)*0.004; if(b.position.y>30) b.position.y=0; });
    O.kelp.forEach(function(k){ k.m.rotation.z=Math.sin(t*0.0012+k.ph)*0.18; });
    if(O.fish) O.fish.forEach(function(f){ var u=f.userData; u.a+=u.sp*16; f.position.set(Math.cos(u.a)*u.r,u.y+Math.sin(t*0.001+u.r)*0.6,Math.sin(u.a)*u.r); f.rotation.y=-u.a; });
    if(O.prop) O.prop.rotation.x+=0.3;
    if(O.caust){ O.caust.position.x=Math.sin(t*0.0007)*10; O.caust.position.z=Math.cos(t*0.0009)*10; O.caust.intensity=1.2+Math.sin(t*0.004)*0.3; }
  }
  function _cullFar(){
    S._cullN=(S._cullN||0)+1; if(S._cullN%12) return;
    var under=S.mineType==='rock'||S.mineType==='gem'; if(!under&&!S._mobile) return;
    var THREE=S.THREE, cam=S.camera; if(!cam||!S.scene) return;
    var R=under?(S._mobile?20:30):55, cp=cam.position;
    if(!S._cullBox) S._cullBox=new THREE.Box3(), S._cullSph=new THREE.Sphere();
    var list=S.scene.children;
    for(var i=0;i<list.length;i++){ var o=list[i];
      if(o.isLight||o.isCamera||o===S.player||(o.userData&&o.userData.noCull)) continue;
      var u=o.userData||(o.userData={});
      if(u._cr==null||u._cpx!==o.position.x||u._cpz!==o.position.z){
        try{ S._cullBox.setFromObject(o); if(S._cullBox.isEmpty()){ u._cr=-1; } else { S._cullBox.getBoundingSphere(S._cullSph); u._cr=S._cullSph.radius; u._cx=S._cullSph.center.x; u._cy=S._cullSph.center.y; u._cz=S._cullSph.center.z; } }catch(e){ u._cr=-1; }
        u._cpx=o.position.x; u._cpz=o.position.z;
      }
      if(u._cr<0||u._cr>R*1.5) continue;              // ground, sky, huge shells: always drawn
      var dx=u._cx-cp.x, dy=u._cy-cp.y, dz=u._cz-cp.z, far=Math.sqrt(dx*dx+dy*dy+dz*dz)-u._cr>R;
      if(far){ if(o.visible){ o.visible=false; u._culled=true; } }
      else if(u._culled){ o.visible=true; u._culled=false; }
    }
  }
  function _updateMinimap(){
    if(!S||!S.el||!S.el.minimap||!S.gridInfo) return;
    var isRock=S.mineType==='rock';
    var isGem=S.mineType==='gem';
    var mm=S.el.minimap;
    mm.style.display=(isRock||isGem)?'block':'none';
    if(!isRock && !isGem) return;
    var ctx=mm.getContext('2d'), gi=S.gridInfo, cw=mm.width/gi.GRID, ch=mm.height/gi.GRID;
    ctx.fillStyle=isGem?'#0a0618':'#0e0c0a'; ctx.fillRect(0,0,mm.width,mm.height);
    for(var mgx=0;mgx<gi.GRID;mgx++) for(var mgz=0;mgz<gi.GRID;mgz++){
      var dug=S.cellDepth[mgx+'_'+mgz]||0;
      if(isGem){
        if(dug>0){ var fg=Math.min(1,dug/10); ctx.fillStyle='rgba('+(60+fg*120|0)+','+(20+fg*40|0)+','+(100+fg*120|0)+',1)'; }
        else { ctx.fillStyle='rgba(30,12,60,1)'; }
      } else {
        var unlocked=isRockCellUnlocked(mgx,mgz);
        if(!unlocked){ ctx.fillStyle='rgba(20,14,10,0.9)'; }
        else if(dug>0){ var fi=Math.min(1,dug/10); ctx.fillStyle='rgba('+(50+fi*90|0)+','+(40+fi*55|0)+','+(25+fi*30|0)+',1)'; }
        else { ctx.fillStyle='rgba(38,30,22,1)'; }
      }
      ctx.fillRect(mgx*cw+1,mgz*ch+1,cw-2,ch-2);
    }
    // Locked area hatching (rock only)
    if(isRock){
      for(var mgx2=0;mgx2<gi.GRID;mgx2++) for(var mgz2=0;mgz2<gi.GRID;mgz2++){
        if(!isRockCellUnlocked(mgx2,mgz2)){ ctx.fillStyle='rgba(180,60,20,0.18)'; ctx.fillRect(mgx2*cw+1,mgz2*ch+1,cw-2,ch-2); }
      }
    }
    // Player position dot
    if(S.miner){
      var px2=(S.miner.position.x+gi.half)/(gi.GRID*gi.CELL)*mm.width;
      var pz2=(S.miner.position.z+gi.half)/(gi.GRID*gi.CELL)*mm.height;
      ctx.fillStyle=isGem?'#d060ff':'#ffd86b'; ctx.beginPath(); ctx.arc(px2,pz2,3,0,Math.PI*2); ctx.fill();
    }
    // Mine type label
    ctx.fillStyle=isGem?'rgba(208,96,255,0.85)':'rgba(255,216,107,0.75)'; ctx.font='bold 8px system-ui'; ctx.textAlign='center';
    ctx.fillText(isGem?'💎 GEM MINE MAP':'TUNNEL MAP · DEPTH '+(S.rockDepthTier||0)+'/3',mm.width/2,mm.height-4);
  }
  // Portrait phones get a wider field of view so the scene doesn't feel zoomed in
  function _fovFor(w,h){ var a=w/Math.max(1,h); return a<0.8?84:a<1.2?76:66; }
  function onResize(){ if(!S||!S.renderer)return; var w=S.overlay.clientWidth,h=S.overlay.clientHeight; S.renderer.setSize(w,h); S.camera.aspect=w/h; S.camera.fov=_fovFor(w,h); S.camera.updateProjectionMatrix(); }

  /* Teardown */
  function exit(){
    if(!S) return; S.disposed=true; persist(); reportCamp(true); _settleCamp();
    document.body.classList.remove('cfg-mine3d-open');
    try{ if(screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); }catch(e){}
    try{ if(document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function(){}); }catch(e){}
    if(S.raf) cancelAnimationFrame(S.raf);
    window.removeEventListener('resize',onResize); window.removeEventListener('keydown',onKey); window.removeEventListener('keyup',onKey);
    try{ if(S.joy)S.joy.destroy(); }catch(e){}
    try{ if(S._joyResize){ window.removeEventListener('resize',S._joyResize); window.removeEventListener('orientationchange',S._joyResize); } }catch(e){}
    // free every mesh, material and texture so going in and out of the mine doesn't pile up graphics memory on phones
    try{ if(S.scene) S.scene.traverse(function(o){ try{ if(o.geometry) o.geometry.dispose(); var ms=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];
      ms.forEach(function(m){ for(var k in m){ var v=m[k]; if(v&&v.isTexture) v.dispose(); } m.dispose(); }); }catch(_){} }); }catch(e){}
    try{ if(S.renderer){ S.renderer.dispose(); if(S.renderer.forceContextLoss) S.renderer.forceContextLoss(); } }catch(e){}
    if(S.overlay&&S.overlay.parentNode) S.overlay.parentNode.removeChild(S.overlay);
    try{ if(global.cfgGame&&global.cfgGame._onMine3DReturn) global.cfgGame._onMine3DReturn(_localEnergy); }catch(e){}
    S=null;
  }

  function buyEnergy(){ /* Get more Energy: leave the mine and open the Energy wallet panel (convert gold, or deposit Energy from Phantom). */ try{ if(!confirm('Get more ARAYA Energy (⚡)?\n\nThis saves your mine and opens the Energy panel on the map, where you can convert gold into Energy or deposit Energy from your wallet.')) return; exit(); setTimeout(function(){ try{ if(global.cfgGame&&global.cfgGame._showPanel) global.cfgGame._showPanel('okk'); }catch(_){} },400); }catch(e){ S.hud.msg('Open the ⚡ Energy panel on the map to get more ARAYA Energy (⚡).'); } }
  function climbUp(){
    if(!S||!S.miner) return;
    var p=S.miner.position;
    var climbCost=p.y<-1.2?Math.ceil(-p.y*2):0;
    if(climbCost>0 && S.stamina<climbCost){ S.hud.msg('💪 Too tired to climb — rest first (costs ⚡'+climbCost+' stamina from '+Math.round(-p.y)+'m down)'); return; }
    if(climbCost>0){ S.stamina-=climbCost; S.hud.refresh(); }
    // For rock mine: teleport player back to the tunnel entrance (do NOT exit the 3D scene)
    if(S.mineType==='rock'){
      var gi2=S.gridInfo, entZrock=gi2?gi2.half-gi2.CELL*0.5:6;
      S.miner.position.set(0, 0, entZrock);
      S.hud.msg('🧗 Climbed back to the tunnel entrance');
      return;
    }
    // For gem mine: snap back to center of the cavern
    if(S.mineType==='gem'){
      S.miner.position.set(0, 0, 0);
      S.hud.msg('🧗 Climbed back to the Crystal Cavern floor');
      return;
    }
    // Sand mine: snap player back to the surface at the pit edge and drop a visual rope
    var gi=S.gridInfo, entZ=gi?gi.half+4:10;
    // (bug report 2026-10-19) out of the pit the rope is a quick trip back to the campfire — handy, so it costs ⚡5
    if(climbCost<=0){ var rc=EP(5); if(playerEnergy()<rc){ S.hud.msg('🪢 The rope shortcut to the campfire costs ⚡'+rc+' Energy'); return; } _localEnergy-=rc; _tmBk('Rope shortcut to camp', -rc); S.hud.refresh(); }
    if(climbCost>0){
      var THREE=S.THREE;
      // Catenary rope: multiple short segments drooping from entrance rim to current depth
      var rimY=0.1, botY=p.y, segCount=Math.max(6,Math.ceil((-botY)*3));
      var rimX=0, rimZ=gi?-(gi.half-0.4):0; // anchored to pit north rim
      var ropeMat=new THREE.MeshStandardMaterial({color:0x8a6a3a,roughness:1});
      for(var ri=0;ri<segCount;ri++){
        var t0=ri/segCount, t1=(ri+1)/segCount;
        // Catenary: x stays at p.x, y curves, z stays near anchor
        var y0=rimY+(botY-rimY)*t0 - Math.sin(t0*Math.PI)*0.35*(-botY);
        var y1=rimY+(botY-rimY)*t1 - Math.sin(t1*Math.PI)*0.35*(-botY);
        var sx=p.x*(1-t0)+rimX*t0, sz=p.z*(1-t0)+rimZ*t0;
        var ex=p.x*(1-t1)+rimX*t1, ez=p.z*(1-t1)+rimZ*t1;
        var mx=(sx+ex)/2, mz=(sz+ez)/2, my=(y0+y1)/2;
        var segLen=Math.hypot(ex-sx,y1-y0,ez-sz);
        if(segLen<0.01) continue;
        var seg=new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.025,segLen,5),ropeMat);
        seg.position.set(mx,my,mz);
        seg.lookAt(ex,y1,ez); seg.rotateX(Math.PI/2);
        S.scene.add(seg); S.ropes.push(seg);
      }
      S.hud.msg('🪢 Rope tied to the pit rim — climbing up (cost ⚡'+climbCost+' stamina)');
    } else {
      S.hud.msg('🧗 Climbed back to the surface');
    }
    S.miner.position.set(0, 0, entZ);
  }

  /** Open the Drone Fleet management panel in the 3D mine side panel. */
  function _openDronePanel() {
    if (!S || !S.el) return;
    var plot = S.plot;
    var plotPlayer = plot && plot.player;
    if (!plotPlayer || !plotPlayer.userId) { S.hud.msg('Sign in to manage your mine drones.'); return; }
    S.el.panelTitle.textContent = '🤖 Mine Drone Fleet';
    var ownedDrones = S.mineDrones || [];

    function renderDronePanel() {
      var html = '<div style="color:#00b4ff;font-size:12px;margin-bottom:10px;">Mine drones launch from the helipad, ferry drill ore to the bank and — once the sand pit is mined out — fly beyond the claim to prospect remote ground for idle earnings. Each cycle costs ARAYA Energy (⚡).</div>';

      // Active fleet
      if (ownedDrones.length === 0) {
        html += '<div style="color:#888;font-size:12px;margin-bottom:10px;">No mine drones owned. Buy them from the map → Drones tab.</div>';
      } else {
        ownedDrones.forEach(function (d, idx) {
          var def = MINE_DRONE_CATALOG[d.droneId];
          if (!def) return;
          var rtDrone = S._droneFleet && S._droneFleet.find(function (dr) { return dr.def.id === d.droneId && dr.slotIndex === d.slotIndex; });
          var stateLabel = rtDrone ? rtDrone.ai.state.replace(/_/g, ' ') : (d.deployed ? 'active' : 'docked');
          html += '<div style="background:rgba(0,180,255,0.07);border:1px solid rgba(0,180,255,0.25);border-radius:8px;padding:9px 11px;margin-bottom:8px;">'
            + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">'
            + '<span style="color:#00b4ff;font-weight:700;">' + def.icon + ' ' + def.name + ' #' + (d.slotIndex + 1) + '</span>'
            + '<span style="font-size:10px;color:#888;">' + stateLabel + '</span>'
            + '</div>'
            + '<div style="font-size:10px;color:#888;margin-bottom:6px;">⚡' + def.arayaCostPerCycle + ' per cycle &nbsp;|&nbsp; Capacity: ' + def.oreCapacity + ' ore &nbsp;|&nbsp; Remote yield: ⚡' + def.remoteMineYield + '</div>'
            + '<div style="display:flex;gap:6px;">'
            + (d.deployed
              ? '<button style="flex:1;padding:6px;background:rgba(255,80,80,0.15);color:#ff5050;border:1px solid rgba(255,80,80,0.3);border-radius:6px;cursor:pointer;font-size:11px;" '
                + 'onclick="window.CFGMine3D&&window.CFGMine3D._recallMineDrone(\'' + d.droneId + '\',' + d.slotIndex + ')">⏹ Recall</button>'
              : '<button style="flex:1;padding:6px;background:rgba(50,205,50,0.15);color:#32cd32;border:1px solid rgba(50,205,50,0.3);border-radius:6px;cursor:pointer;font-size:11px;" '
                + 'onclick="window.CFGMine3D&&window.CFGMine3D._deployMineDrone(\'' + d.droneId + '\',' + d.slotIndex + ')">▶ Deploy</button>')
            + '</div>'
            + '</div>';
        });
      }

      html += '<div style="margin-top:10px;font-size:10px;color:#666;">Buy more drones on the 2D map — Drones tab → Mine Drones Store.</div>';
      S.el.panelBody.innerHTML = html;
      S.el.panel.style.display = 'block';
    }

    renderDronePanel();
  }

  /** Deploy a mine drone from the panel (marks it deployed server-side and spawns it in scene). */
  function _deployMineDroneFromPanel(droneId, slotIndex) {
    if (!S) return;
    var d = (S.mineDrones || []).find(function (d) { return d.droneId === droneId && d.slotIndex === slotIndex; });
    if (!d) return;
    var def = MINE_DRONE_CATALOG[droneId];
    if (!def) return;
    d.deployed = true;
    persist();
    // Spawn the drone mesh
    var half = S.gridInfo ? S.gridInfo.half : 8;
    var droneObj = _buildMineDroneMesh(S.scene, half, slotIndex, def);
    if (!S._droneFleet) S._droneFleet = [];
    S._droneFleet.push(droneObj);
    // Show badge
    if (S.el && S.el.droneFleetBadge) S.el.droneFleetBadge.style.display = 'flex';
    S.hud.msg('🤖 ' + def.name + ' deployed!');
    // Notify server
    var plotPlayer = S.plot && S.plot.player;
    if (plotPlayer && plotPlayer.userId) {
      var _ga1=_gapi(); if(_ga1) _ga1.post('/mine-drone/deploy', { userId: plotPlayer.userId, droneId: droneId, slotIndex: slotIndex }).catch(function () {});
    }
    _openDronePanel();
  }

  /** Recall a mine drone (stops it, returns to dock state). */
  function _recallMineDroneFromPanel(droneId, slotIndex) {
    if (!S) return;
    var d = (S.mineDrones || []).find(function (d) { return d.droneId === droneId && d.slotIndex === slotIndex; });
    if (d) d.deployed = false;
    // Remove from fleet and dispose mesh
    if (S._droneFleet) {
      var idx = S._droneFleet.findIndex(function (dr) { return dr.def.id === droneId && dr.slotIndex === slotIndex; });
      if (idx !== -1) {
        var dr = S._droneFleet[idx];
        if (dr.group && S.scene) S.scene.remove(dr.group);
        S._droneFleet.splice(idx, 1);
      }
    }
    if (S.el && S.el.droneFleetBadge && (!S._droneFleet || S._droneFleet.length === 0)) {
      S.el.droneFleetBadge.style.display = 'none';
    }
    persist();
    // Notify server
    var plotPlayer = S.plot && S.plot.player;
    if (plotPlayer && plotPlayer.userId) {
      var _ga2=_gapi(); if(_ga2) _ga2.post('/mine-drone/recall', { userId: plotPlayer.userId, droneId: droneId, slotIndex: slotIndex }).catch(function () {});
    }
    S.hud.msg('🤖 Drone recalled to dock.');
    _openDronePanel();
  }

  /** Buy a mine drone directly from the 3D helipad panel. */
  function _buyMineDroneFromHelipad(droneId) {
    if (!S) return;
    var plotPlayer = S.plot && S.plot.player;
    if (!plotPlayer || !plotPlayer.userId) { S.hud.msg('Sign in to buy drones.'); return; }
    var def = MINE_DRONE_CATALOG[droneId];
    if (!def) return;
    // Check max 3 per type
    var owned = (S.mineDrones||[]).filter(function(d){ return d.droneId===droneId; });
    if (owned.length >= MINE_DRONE_MAX_PER_TYPE) { S.hud.msg('Your helipad holds '+MINE_DRONE_MAX_PER_TYPE+' '+def.name+' drones — that\'s the maximum.'); return; }
    var api=_gapi(); if(!api){ S.hud.msg('Sign in to buy drones.'); return; }
    S.hud.msg('🤖 Purchasing '+def.name+'…');
    api.post('/buy-mine-drone', { userId: plotPlayer.userId, droneId: droneId })
      .then(function(resp) {
        if (!resp || !resp.ok) throw new Error(resp&&resp.error||'Purchase failed');
        var lp=_livePlayer(); if(lp && isFinite(resp.goldBalance)) lp.gold=Number(resp.goldBalance);
        S.hud.msg('🤖 '+def.name+' added to your fleet! Deploy it from the helipad. Gold: '+Math.floor(resp.goldBalance||0).toLocaleString()+'💰');
        S.hud.refresh(); return _syncMineDrones();
      })
      .then(function(){ openBuilding('helipad'); })
      .catch(function(err) { S.hud.msg('❌ '+((err&&err.message)||'Purchase failed')); });
  }

  /** Apply an upgrade to a mine drone from the 3D helipad panel. */
  function _upgradeMineDroneFromHelipad(droneId, slotIndex, upgradeId, cost) {
    if (!S) return;
    var plotPlayer = S.plot && S.plot.player;
    if (!plotPlayer || !plotPlayer.userId) { S.hud.msg('Sign in to upgrade drones.'); return; }
    S.hud.msg('🔧 Applying upgrade…');
    var api=_gapi(); if(!api){ S.hud.msg('Sign in to upgrade drones.'); return; }
    api.post('/upgrade-mine-drone', { userId: plotPlayer.userId, droneId: droneId, slotIndex: slotIndex, upgradeId: upgradeId })
      .then(function(resp) {
        if (!resp || !resp.ok) { S.hud.msg('❌ '+(resp&&resp.error||'Upgrade failed')); return; }
        var lp=_livePlayer(); if(lp && isFinite(resp.goldBalance)) lp.gold=Number(resp.goldBalance); S.hud.refresh();
        S.hud.msg('✅ Upgrade installed! Gold: '+Math.floor(resp.goldBalance||0).toLocaleString()+'💰');
        // Update local mineDrones appliedUpgrades
        var d = (S.mineDrones||[]).find(function(dd){ return dd.droneId===droneId&&dd.slotIndex===slotIndex; });
        if (d) d.appliedUpgrades = resp.drone.appliedUpgrades || d.appliedUpgrades;
        persist();
        openBuilding('helipad');
      })
      .catch(function(err) { S.hud.msg('❌ '+((err&&err.message)||'Upgrade failed')); });
  }

  // The cloud refused this device's copy of a camp (it had lost the camp's progress) and restored the
  // real one: if that camp is open right now, close it so the restored save is what you play.
  try { global.addEventListener('tm-camp-restored', function(e){ try{ if(S && S.profile && e.detail && String(e.detail.plotId)===String(S.profile.plotId)){ S._noPersist=true; alert('☁️ This camp had a reset copy on this device — your real progress (mine level, workers, buildings) was restored from the cloud. Reopen the camp to continue.'); exit(); } }catch(_){} }); } catch(_){}
  global.CFGMine3D = { enter:enter, exit:exit, isOpen:function(){ return !!S; }, pendingTm:function(uid){ return (_campUid && (!uid || uid===_campUid)) ? Math.round((_localEnergy||0)*100)/100 : null; }, _dbg:function(){ return S; }, _openPanel:function(k){ if(S) openBuilding(k); }, persist:function(){ try{ if(S&&S.plot) persist(); }catch(e){} }, _catalog:CATALOG, _openDronePanel:_openDronePanel, _openHelipad:function(){ if(S) openBuilding('helipad'); }, _deployMineDrone:_deployMineDroneFromPanel, _recallMineDrone:_recallMineDroneFromPanel };
})(window);
