/* ─────────────────────────────────────────────────────────────────────────────
   tm-gemrender.js — a physically based gemstone ray tracer (WebGL, no libraries).
   The stone is built from a design's real facet table: every facet is a plane at its cutting angle
   and index (96-tooth gear), and the stone is the intersection of those half-spaces. A fragment
   shader then traces light through it the way GemCut Studio / GemRay do: Fresnel reflection at the
   surface, refraction in, multiple internal reflections (with total internal reflection), Beer-Lambert
   colour absorption along the path, and dispersion (red, green and blue traced at their own refractive
   index from the gem's real RI and dispersion). Lighting is a studio dome with the viewer's head
   shadow, the standard way faceters judge a design face-up.
     TMGemRender.view(canvas, { design: tiers, gem: 'Amethyst' | {ri, disp, color:[r,g,b], depth} })
     TMGemRender.thumb(tiers, gem, size) → data: URL (cached)
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMGemRender) return;
  var MAXP = 160;
  // Gem optics (standard gemmological constants): refractive index, dispersion (B–G), body colour, colour depth
  var GEMS = {
    'Diamond': [2.417, 0.044, [1, 1, 1], 0], 'Cubic Zirconia': [2.16, 0.060, [1, 1, 1], 0], 'Moissanite': [2.65, 0.104, [0.98, 1, 0.97], 0.3],
    'Rock Crystal': [1.544, 0.013, [1, 1, 1], 0], 'Quartz': [1.544, 0.013, [1, 1, 1], 0], 'Amethyst': [1.544, 0.013, [0.62, 0.36, 0.86], 1.4], 'Citrine': [1.544, 0.013, [1, 0.72, 0.25], 1.2], 'Smoky Quartz': [1.544, 0.013, [0.55, 0.45, 0.35], 1.6], 'Rose Quartz': [1.544, 0.013, [1, 0.78, 0.84], 0.9], 'Ametrine': [1.544, 0.013, [0.8, 0.55, 0.7], 1.2], 'Prasiolite': [1.544, 0.013, [0.75, 0.95, 0.7], 0.9],
    'Ruby': [1.770, 0.018, [0.95, 0.12, 0.28], 2.2], 'Sapphire': [1.770, 0.018, [0.18, 0.32, 0.95], 2.0], 'Yellow Sapphire': [1.770, 0.018, [1, 0.85, 0.3], 1.2], 'Pink Sapphire': [1.770, 0.018, [1, 0.45, 0.7], 1.3], 'Padparadscha': [1.770, 0.018, [1, 0.6, 0.5], 1.2], 'Montana Sapphire': [1.770, 0.018, [0.35, 0.65, 0.8], 1.5], 'Yogo Sapphire': [1.770, 0.018, [0.2, 0.3, 0.95], 2.1],
    'Emerald': [1.577, 0.014, [0.2, 0.85, 0.45], 2.0], 'Aquamarine': [1.577, 0.014, [0.6, 0.88, 1], 1.0], 'Morganite': [1.580, 0.014, [1, 0.75, 0.78], 0.9], 'Heliodor': [1.577, 0.014, [1, 0.9, 0.4], 1.0], 'Goshenite': [1.577, 0.014, [1, 1, 1], 0], 'Red Beryl': [1.570, 0.014, [0.9, 0.2, 0.35], 1.8],
    'Almandine Garnet': [1.790, 0.024, [0.62, 0.08, 0.16], 2.6], 'Garnet': [1.760, 0.024, [0.6, 0.08, 0.14], 2.6], 'Pyrope Garnet': [1.746, 0.022, [0.7, 0.07, 0.12], 2.6], 'Rhodolite Garnet': [1.760, 0.024, [0.78, 0.2, 0.45], 2.0], 'Spessartite Garnet': [1.810, 0.027, [1, 0.45, 0.1], 1.8], 'Tsavorite Garnet': [1.740, 0.028, [0.2, 0.85, 0.35], 1.8], 'Demantoid Garnet': [1.888, 0.057, [0.5, 0.9, 0.3], 1.4], 'Hessonite Garnet': [1.740, 0.028, [1, 0.6, 0.25], 1.6],
    'Tourmaline': [1.624, 0.017, [0.3, 0.75, 0.45], 1.8], 'Rubellite Tourmaline': [1.624, 0.017, [0.95, 0.25, 0.5], 1.8], 'Indicolite Tourmaline': [1.624, 0.017, [0.25, 0.55, 0.85], 1.8], 'Paraiba Tourmaline': [1.624, 0.017, [0.2, 0.9, 0.95], 1.2], 'Watermelon Tourmaline': [1.624, 0.017, [0.92, 0.32, 0.52], 1.6], 'Schorl': [1.65, 0.017, [0.08, 0.085, 0.09], 4],
    'Topaz': [1.620, 0.014, [1, 0.85, 0.6], 0.8], 'Blue Topaz': [1.620, 0.014, [0.55, 0.8, 1], 1.0], 'Imperial Topaz': [1.630, 0.014, [1, 0.62, 0.3], 1.3], 'Spinel': [1.718, 0.020, [0.95, 0.25, 0.4], 1.8], 'Peridot': [1.670, 0.020, [0.65, 0.88, 0.2], 1.5],
    'Zircon': [1.950, 0.039, [0.55, 0.85, 1], 0.9], 'Tanzanite': [1.700, 0.019, [0.45, 0.4, 0.95], 1.8], 'Iolite': [1.550, 0.017, [0.45, 0.45, 0.9], 1.6], 'Kunzite': [1.670, 0.017, [1, 0.72, 0.9], 0.9], 'Hiddenite': [1.670, 0.017, [0.65, 0.95, 0.6], 1.0],
    'Fluorite': [1.434, 0.007, [0.65, 0.5, 0.9], 1.0], 'Apatite': [1.640, 0.013, [0.3, 0.85, 0.85], 1.4], 'Sphene': [1.950, 0.051, [0.85, 0.9, 0.3], 1.3], 'Chrysoberyl': [1.750, 0.015, [0.85, 0.9, 0.35], 1.2], 'Alexandrite': [1.750, 0.015, [0.35, 0.65, 0.5], 1.6],
    'Kyanite': [1.720, 0.020, [0.3, 0.45, 0.9], 1.8], 'Benitoite': [1.780, 0.044, [0.35, 0.5, 1], 1.4], 'Andalusite': [1.640, 0.016, [0.75, 0.65, 0.35], 1.4], 'Scapolite': [1.550, 0.017, [1, 0.9, 0.6], 0.8], 'Danburite': [1.633, 0.017, [1, 1, 0.95], 0.2],
    'Rhodochrosite': [1.600, 0.015, [1, 0.5, 0.6], 1.4], 'Rhodonite': [1.730, 0.017, [0.9, 0.45, 0.55], 2.4], 'Labradorite': [1.560, 0.012, [0.85, 0.85, 0.8], 0.6], 'Sunstone': [1.540, 0.012, [1, 0.6, 0.4], 1.2], 'Diopside': [1.680, 0.019, [0.2, 0.7, 0.3], 1.9],
  };
  function gemFromName(name) {
    var n = String(name || ''), best = null;
    var at = -1, nl = n.toLowerCase(); Object.keys(GEMS).forEach(function (k) { var i = nl.lastIndexOf(k.toLowerCase()); if (i < 0) return; var e = i + k.length; if (e > at || (e === at && k.length > best.length)) { best = k; at = e; } });   // (2026-10-21) the species is the LAST gem word: "Sapphire Mountain Kyanite" is kyanite
    if (!best) { var map = [[/garnet/i, 'Garnet'], [/sapphire|corundum/i, 'Sapphire'], [/ruby/i, 'Ruby'], [/quartz|crystal/i, 'Quartz'], [/beryl|emerald/i, 'Emerald'], [/tourmaline/i, 'Tourmaline'], [/topaz/i, 'Topaz'], [/zircon/i, 'Zircon'], [/fluorite/i, 'Fluorite'], [/kyanite/i, 'Kyanite'], [/rhodonite/i, 'Rhodonite'], [/diamond/i, 'Diamond'], [/amethyst/i, 'Amethyst'], [/alexandrite/i, 'Alexandrite']];
      for (var i = 0; i < map.length; i++) if (map[i][0].test(n)) { best = map[i][1]; break; } }
    var g = GEMS[best || 'Quartz']; return { name: best || 'Quartz', ri: g[0], disp: g[1], color: g[2], depth: g[3] };
  }

  /* ── the stone from a facet table: planes {n:[x,y,z], d} with the stone = { p : n·p ≤ d } ──
     Reconstructed the way the stone is cut, since the table only gives angles and indexes:
       • the index gear is read from the indexes used (96, 64, 80, 72, 120 …)
       • the girdle tiers (90°) make the outline; the first girdle tier sets its size
       • pavilion tiers are cut until they meet the girdle outline (they never cut into it); tiers that repeat
         the same indexes (step cuts) are staggered down toward the culet
       • the steep crown tiers (bezels, upper girdles) meet the girdle; the table sits at 55% of the outline;
         the shallower crown tiers (stars, upper steps) meet the table edge, staggered for steps */
  function poly2(lines) {   // convex polygon = intersection of half-planes a·x + b·z <= c
    var poly = [[-9, -9], [9, -9], [9, 9], [-9, 9]];
    lines.forEach(function (L) {
      var out = [], m = poly.length; if (!m) return;
      for (var i = 0; i < m; i++) { var A = poly[i], B = poly[(i + 1) % m], da = L[0] * A[0] + L[1] * A[1] - L[2], db = L[0] * B[0] + L[1] * B[1] - L[2];
        if (da <= 1e-9) out.push(A); if ((da < -1e-9 && db > 1e-9) || (da > 1e-9 && db < -1e-9)) { var t = da / (da - db); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } }
      poly = out;
    });
    return poly;
  }
  function gearOf(all) {
    var mx = 0; all.forEach(function (r) { r.ix.forEach(function (q) { if (q > mx) mx = q; }); });
    var G = [32, 48, 64, 72, 80, 96, 120, 128, 144, 160, 180, 192, 200, 240, 360];
    for (var i = 0; i < G.length; i++) if (mx <= G[i]) return G[i];
    return 96;
  }
  function planes(t) {
    t = t || {}; var P = [], R = 1, gt = 0.03, rows = { pav: [], crown: [] };
    Object.keys(t).forEach(function (sec) { (t[sec] || []).forEach(function (r) { if (r[1] == null) return; var isPav = sec.indexOf('pav') === 0, ix = String(r[2] || '').split(/[-\s,]+/).filter(Boolean).map(function (q) { return parseInt(q, 10); }).filter(function (q) { return isFinite(q); });
      rows[isPav ? 'pav' : 'crown'].push({ a: Number(r[1]), ix: ix, table: !ix.length || r[1] < 0.5, girdle: Math.abs(r[1] - 90) < 0.01 }); }); });
    if (!rows.pav.length && !rows.crown.length) {   // a standard round brilliant if there's no table
      rows.pav = [{ a: Math.max(40.75, PAV_MIN), ix: [96, 12, 24, 36, 48, 60, 72, 84] }, { a: Math.max(41.8, PAV_MIN + 1), ix: [3, 9, 15, 21, 27, 33, 39, 45, 51, 57, 63, 69, 75, 81, 87, 93] }];
      rows.crown = [{ a: 42, ix: [3, 9, 15, 21, 27, 33, 39, 45, 51, 57, 63, 69, 75, 81, 87, 93] }, { a: 34.5, ix: [96, 12, 24, 36, 48, 60, 72, 84] }, { a: 20, ix: [6, 18, 30, 42, 54, 66, 78, 90] }, { a: 0, ix: [], table: true }];
    }
    var all = rows.pav.concat(rows.crown), gear = gearOf(all);
    var phi = function (i) { return (i % gear) / gear * Math.PI * 2; };
    var nOf = function (a, f, up) { var th = a * Math.PI / 180; return [Math.sin(th) * Math.cos(f), up * Math.cos(th), Math.sin(th) * Math.sin(f)]; };
    // girdle outline
    var gRows = all.filter(function (r) { return r.girdle && r.ix.length; }), gN = 0; gRows.forEach(function (r) { gN += r.ix.length; });
    if (!gN || gN > 64) { var rr = []; for (var k = 0; k < 48; k++) rr.push(k * gear / 48); gRows = [{ ix: rr }]; }
    var gLines = [], corner = R / Math.cos(Math.PI / Math.max(3, gRows[0].ix.length));
    gRows.forEach(function (r, k) { var dd = k ? R + 0.5 * (corner - R) : R; r.ix.forEach(function (i) { var f = phi(i); P.push({ n: [Math.cos(f), 0, Math.sin(f)], d: dd }); gLines.push([Math.cos(f), Math.sin(f), dd]); }); });
    var outline = poly2(gLines), inR = Math.min.apply(null, gLines.map(function (L) { return L[2]; }));
    var meet = function (n, ring, y) { if (!ring || ring.length < 3) { ring = outline; y = (n[1] < 0 ? -gt : gt); } var m = -1e9; ring.forEach(function (p) { var v = n[0] * p[0] + n[1] * y + n[2] * p[1]; if (v > m) m = v; }); return m; };
    var key = function (r) { return r.ix.slice().sort(function (a, b) { return a - b; }).join(','); };
    var ringAt = function (y, side, up) {   // cross-section of the girdle outline and the planes so far on one side, at height y
      var L = gLines.slice(); side.forEach(function (q) { L.push([q.n[0], q.n[2], q.d - q.n[1] * y]); }); return poly2(L); };
    // pavilion
    var pav = rows.pav.filter(function (r) { return !r.girdle && !r.table && r.ix.length; }), pavP = [], flat = rows.pav.some(function (r) { return r.table; });
    var groups = {}; pav.forEach(function (r) { (groups[key(r)] = groups[key(r)] || []).push(r); });
    Object.keys(groups).forEach(function (kk) {
      var g = groups[kk].slice().sort(function (a, b) { return b.a - a.a; }), depth0 = null;
      g.forEach(function (r, j) {
        var y = -gt, ring = outline;
        if (j) { if (depth0 == null) depth0 = 0.6; y = -gt - depth0 * j / g.length; ring = ringAt(y, pavP, -1); if (ring.length < 3) { y = -gt; ring = outline; } }
        r.ix.forEach(function (i) { var n = nOf(r.a, phi(i), -1), q = { n: n, d: meet(n, ring, y) }; P.push(q); pavP.push(q); });
        if (!j) { var th = g[0].a * Math.PI / 180; depth0 = Math.max(0.05, inR * Math.tan(th)); }
      });
    });
    if (flat || !pavP.length) {   // flat culet / flat back
      var hc = pavP.length ? Math.min.apply(null, pavP.map(function (q) { return q.d / Math.max(0.05, -q.n[1]); })) : gt + 0.15;
      P.push({ n: [0, -1, 0], d: pavP.length ? hc * 0.9 : hc });
    }
    // crown
    var cr = rows.crown.filter(function (r) { return !r.girdle && !r.table && r.ix.length; }), crP = [];
    var maxA = cr.reduce(function (m, r) { return Math.max(m, r.a); }, 0), steep = cr.filter(function (r) { return r.a >= maxA - 12; }), shallow = cr.filter(function (r) { return r.a < maxA - 12; }).sort(function (a, b) { return b.a - a.a; });
    steep.forEach(function (r) { r.ix.forEach(function (i) { var n = nOf(r.a, phi(i), 1), q = { n: n, d: meet(n, outline, gt) }; P.push(q); crP.push(q); }); });
    var mainA = steep.length ? Math.min.apply(null, steep.map(function (r) { return r.a; })) : 30;
    var H = gt + Math.max(0.04, inR * 0.45 * Math.tan(Math.min(60, mainA) * Math.PI / 180));
    shallow.forEach(function (r, j) {
      var y = gt + (H - gt) * (j + 1) / shallow.length, ring = ringAt(y, crP, 1); if (ring.length < 3) { ring = ringAt(H, crP, 1); y = H; }
      r.ix.forEach(function (i) { var n = nOf(r.a, phi(i), 1), q = { n: n, d: meet(n, ring, y) }; P.push(q); crP.push(q); });
    });
    P.push({ n: [0, 1, 0], d: H });   // table
    // fit the stone to the view: scale so the girdle outline's farthest corner sits at radius 1
    var rmax = outline.reduce(function (m, p) { return Math.max(m, Math.hypot(p[0], p[1])); }, 0) || 1;
    if (rmax > 1.0001) P.forEach(function (q) { q.d /= rmax; });
    P.push({ n: [0, -1, 0], d: 3 }); P.push({ n: [0, 1, 0], d: 3 });   // safety caps: the stone is always closed
    return P.length > MAXP ? null : P;
  }

  var VS = 'attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}';
  var FS = [
    'precision highp float;varying vec2 v;uniform vec4 P[' + MAXP + '];uniform int N;uniform vec3 ior;uniform vec3 absb;uniform float rot;uniform float tilt;uniform float asp;uniform float bg;',
    'uniform int ZM;uniform int ZN;uniform vec4 ZS[6];',   // colour zoning: mode (1 round core→rim, 2 cube growth bands, 3 across the stone), stops (absorption rgb, outer edge)
    /* (Ryan 2026-10-27) brighter, livelier stones: a fuller studio dome (soft boxes all round, only a small soft shadow of the viewer
       overhead) plus five small point lights that throw sharp sparkles as the stone turns. Light that leaves through the PAVILION sees
       what is under the stone — that is a true window, and it is the only place a well-cut stone should look dark/see-through. */
    'vec3 env(vec3 d){float c=d.y;float a=atan(d.z,d.x);',
    ' float ring=(smoothstep(-.35,-.05,c)*.55+smoothstep(.0,.22,c)*.45)*(1.-smoothstep(.985,.995,c)*.45);',   // light-tent walls reach just below the horizon; only steeply downward (through the pavilion = a window) is dark
    ' float seg=.62+.38*smoothstep(-.4,.4,sin(a*6.+1.3))*smoothstep(-.6,.4,sin(acos(clamp(c,-1.,1.))*7.));',
    ' float low=smoothstep(-.25,.05,c)*.07;',
    ' float sp=pow(max(dot(d,normalize(vec3(.55,.8,.2))),0.),900.)+pow(max(dot(d,normalize(vec3(-.6,.7,.35))),0.),900.)+pow(max(dot(d,normalize(vec3(.1,.75,-.65))),0.),900.)',
    '  +pow(max(dot(d,normalize(vec3(-.25,.55,-.8))),0.),1400.)+pow(max(dot(d,normalize(vec3(.75,.45,-.45))),0.),1400.);',
    ' return vec3(.05)+vec3(1.,.99,.97)*(ring*seg*2.5+low)+vec3(1.,.98,.92)*sp*14.;}',
    'float zab(vec3 q,int ch,float base){if(ZM==0)return base;float u=ZM==1?length(q.xz):ZM==2?max(abs(q.x),abs(q.z))*1.12:(q.x*.5+.5);',
    ' vec3 a3=ZS[0].xyz;for(int k=0;k<6;k++){if(k>=ZN)break;a3=ZS[k].xyz;if(u<=ZS[k].w)break;}return ch==0?a3.r:ch==1?a3.g:a3.b;}',
    'float fres(float ci,float n1,float n2){float r0=(n1-n2)/(n1+n2);r0*=r0;float x=1.-ci;return r0+(1.-r0)*x*x*x*x*x;}',
    'float trace(vec3 ro,vec3 rd,float n,int ch){',
    ' float tn=-1e9,tf=1e9;vec3 nn=vec3(0.);',
    ' for(int i=0;i<' + MAXP + ';i++){if(i>=N)break;vec3 q=P[i].xyz;float dn=dot(q,rd);float ds=P[i].w-dot(q,ro);',
    '  if(abs(dn)<1e-6){if(ds<0.)return -1.;continue;}float t=ds/dn;if(dn<0.){if(t>tn){tn=t;nn=q;}}else{if(t<tf)tf=t;}}',
    ' if(tn>tf||tf<0.)return -1.;',
    ' vec3 p=ro+rd*tn;float ci=clamp(-dot(rd,nn),0.,1.);float R=fres(ci,1.,n);',
    ' vec3 e=env(reflect(rd,nn));float acc=R*(ch==0?e.r:ch==1?e.g:e.b);float tp=1.-R;',
    ' vec3 dir=refract(rd,nn,1./n);float ab=(ch==0?absb.r:ch==1?absb.g:absb.b);',
    ' for(int b=0;b<9;b++){float tb=1e9;vec3 bn=vec3(0.,1.,0.);',
    '  for(int i=0;i<' + MAXP + ';i++){if(i>=N)break;vec3 q=P[i].xyz;float dn=dot(q,dir);if(dn<=1e-5)continue;float t=(P[i].w-dot(q,p))/dn;if(t>1e-4&&t<tb){tb=t;bn=q;}}',
    '  if(tb>1e8)break;float az=ZM==0?ab:(zab(p+dir*tb*.125,ch,ab)+zab(p+dir*tb*.375,ch,ab)+zab(p+dir*tb*.625,ch,ab)+zab(p+dir*tb*.875,ch,ab))*.25;p+=dir*tb;tp*=exp(-az*tb);',
    '  float co=dot(dir,bn);float k=1.-n*n*(1.-co*co);',
    '  if(k<0.){dir=dir-2.*co*bn;continue;}',
    '  float Fr=fres(co,n,1.);vec3 od=refract(dir,-bn,n);vec3 ee=env(od);acc+=tp*(1.-Fr)*(ch==0?ee.r:ch==1?ee.g:ee.b);tp*=Fr;dir=dir-2.*co*bn;}',
    ' return acc+tp*.4;}',   // light still bouncing after 9 reflections is mostly returned, not lost to black
    'void main(){vec2 uv=v;uv.x*=asp;',
    ' float ct=cos(tilt),st=sin(tilt);vec3 ro=vec3(0.,3.2,0.);vec3 rd=normalize(vec3(uv.x*.42,-1.,uv.y*.42));',
    ' ro=vec3(ro.x,ro.y*ct-ro.z*st,ro.y*st+ro.z*ct);rd=vec3(rd.x,rd.y*ct-rd.z*st,rd.y*st+rd.z*ct);',
    ' float cr=cos(rot),sr=sin(rot);ro=vec3(ro.x*cr-ro.z*sr,ro.y,ro.x*sr+ro.z*cr);rd=vec3(rd.x*cr-rd.z*sr,rd.y,rd.x*sr+rd.z*cr);',
    ' float r=trace(ro,rd,ior.r,0);if(r<0.){gl_FragColor=bg<0.?vec4(0.):vec4(vec3(bg),1.);return;}',
    ' float g=trace(ro,rd,ior.g,1);float b=trace(ro,rd,ior.b,2);',
    ' vec3 c=vec3(r,g,b);c=c/(1.+c*.35);gl_FragColor=vec4(pow(c,vec3(1./1.8)),1.);}'
  ].join('\n');

  function program(gl) {
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    return { pr: pr, u: function (n) { return gl.getUniformLocation(pr, n); } };
  }
  var _pmemo = new WeakMap(), _nod = {}, PAV_MIN = 0;
  function g0ri(gem) { var g = typeof gem === 'string' ? gemFromName(gem) : (gem && gem.ri ? gem : gemFromName(gem && gem.name)); return g.ri || 1.54; }
  function tunePav(t, want, exact) { var o = {}; Object.keys(t).forEach(function (sec) { var pav = sec.indexOf('pav') === 0;
      o[sec] = (t[sec] || []).map(function (r) { if (!pav || r[1] == null || Math.abs(r[1] - 90) < 0.01 || r[1] < 0.5) return r; var a = Number(r[1]), na = exact ? want + (a - 41) * 0.5 : Math.max(a, want); var q = r.slice(); q[1] = Math.min(62, na); return q; }); });
    return o; }
  function setup(gl, prog, design, gem, rot, tilt, asp, bg) {
    var g = typeof gem === 'string' ? gemFromName(gem) : (gem && gem.ri ? gem : gemFromName(gem && gem.name));
    /* (Ryan 2026-10-27) a cutter sets the PAVILION for the material: light only returns through the crown if the pavilion mains are steeper
       than the stone's critical angle (asin 1/RI) — fluorite (RI 1.43) needs ~46°, quartz/beryl ~45°, diamond ~41°. Catalogue designs are tuned
       to the stone, so the only dark see-through "windows" left are real ones: a stone cut with too shallow a pavilion (gem.pavDeg). */
    var crit = Math.asin(1 / Math.max(1.3, g0ri(gem))) * 180 / Math.PI, want = gem && gem.pavDeg ? Number(gem.pavDeg) : (gem && gem.tune === false ? 0 : Math.max(crit, (90 + crit) / 3) + (g0ri(gem) >= 1.5 && g0ri(gem) < 1.7 ? 3 : 1.5));   // both internal bounces under the table must beat the critical angle: θ ≥ crit and 3θ − 90 ≥ crit
    var mk = (design || _nod), memo = _pmemo.get(mk) || {}, pk = want ? want.toFixed(1) : 'raw', P = memo[pk];
    if (!P) { var tuned = want && design ? tunePav(design, want, gem && gem.pavDeg) : design; PAV_MIN = design ? 0 : want; P = planes(tuned) || (PAV_MIN = want, planes(null)); PAV_MIN = 0; memo[pk] = P; _pmemo.set(mk, memo); }
    var arr = new Float32Array(MAXP * 4);
    P.forEach(function (q, i) { arr[i * 4] = q.n[0]; arr[i * 4 + 1] = q.n[1]; arr[i * 4 + 2] = q.n[2]; arr[i * 4 + 3] = q.d; });
    gl.useProgram(prog.pr);
    gl.uniform4fv(prog.u('P'), arr); gl.uniform1i(prog.u('N'), P.length);
    gl.uniform3f(prog.u('ior'), g.ri - g.disp * 0.5, g.ri, g.ri + g.disp * 0.5);
    var dep = g.depth || 0, Z = g.zone, zs = new Float32Array(24), zn = 0;
    if (Z && Z.stops && Z.stops.length) { var zd = Math.max(0.6, dep || 1); Z.stops.slice(0, 6).forEach(function (s, i) { var c = s.c || [1, 1, 1]; zs[i * 4] = -Math.log(Math.max(0.03, c[0])) * zd; zs[i * 4 + 1] = -Math.log(Math.max(0.03, c[1])) * zd; zs[i * 4 + 2] = -Math.log(Math.max(0.03, c[2])) * zd; zs[i * 4 + 3] = s.to; zn = i + 1; }); }
    gl.uniform1i(prog.u('ZM'), zn ? (Z.mode || 1) : 0); gl.uniform1i(prog.u('ZN'), zn); gl.uniform4fv(prog.u('ZS'), zs);
    gl.uniform3f(prog.u('absb'), -Math.log(Math.max(0.03, g.color[0])) * dep, -Math.log(Math.max(0.03, g.color[1])) * dep, -Math.log(Math.max(0.03, g.color[2])) * dep);
    gl.uniform1f(prog.u('rot'), rot); gl.uniform1f(prog.u('tilt'), tilt); gl.uniform1f(prog.u('asp'), asp); gl.uniform1f(prog.u('bg'), bg == null ? 0.11 : bg);
    return g;
  }
  /* live viewer on a canvas: drag to tilt/rock the stone like a faceter does */
  function view(cv, opts) {
    opts = opts || {}; var gl = cv.getContext('webgl', { preserveDrawingBuffer: true }) || cv.getContext('experimental-webgl'); if (!gl) return null;
    var prog; try { prog = program(gl); } catch (e) { console.warn('[gemrender]', e); return null; }
    var st = { design: opts.design, gem: opts.gem || 'Amethyst', rot: 0.3, tilt: 0.12, auto: opts.auto !== false, raf: 0, drag: null };
    function draw() {
      var dpr = Math.min(opts.maxPx ? 2 : 1.5, w.devicePixelRatio || 1), sc = Math.min(1, (opts.maxPx || 420) / Math.max(1, cv.clientWidth * dpr)), W = Math.round(cv.clientWidth * dpr * sc), H = Math.round(cv.clientHeight * dpr * sc);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      gl.viewport(0, 0, W, H); setup(gl, prog, st.design, st.gem, st.rot, st.tilt, W / Math.max(1, H), opts.bg); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    var last = 0;
    (function loop(t) { if (!cv.isConnected) return; st.raf = requestAnimationFrame(loop); if (d.hidden || !cv.clientWidth || t - last < 33) return; last = t;
      if (st.auto && !st.drag) { st.rot += 0.008; st.tilt = 0.12 + Math.sin(t / 1600) * 0.1; } draw(); })(0);
    cv.style.touchAction = 'none';
    cv.addEventListener('pointerdown', function (e) { st.drag = { x: e.clientX, y: e.clientY }; });
    w.addEventListener('pointerup', function () { st.drag = null; });
    cv.addEventListener('pointermove', function (e) { if (!st.drag) return; st.rot += (e.clientX - st.drag.x) * 0.01; st.tilt = Math.max(-0.7, Math.min(0.7, st.tilt + (e.clientY - st.drag.y) * 0.006)); st.drag = { x: e.clientX, y: e.clientY }; });
    return { set: function (o) { if (o.design) st.design = o.design; if (o.gem) st.gem = o.gem; }, stop: function () { cancelAnimationFrame(st.raf); }, gem: function () { return typeof st.gem === 'string' ? gemFromName(st.gem) : st.gem; } };
  }
  /* still images (for inventories and lists), rendered once and cached */
  var _off = null, _cache = {};
  function thumb(design, gem, size, key, o) {   // o: { bg: -1 for a transparent background, rot, tilt }
    o = o || {}; size = size || 160; var k = key ? key + '|' + size + (o.bg != null ? '|' + o.bg + '|' + o.tilt + '|' + o.rot : '') : null; if (k && _cache[k]) return _cache[k];
    try {
      if (!_off) { var c = d.createElement('canvas'); var gl = c.getContext('webgl', { preserveDrawingBuffer: true }); if (!gl) return null; _off = { c: c, gl: gl, prog: program(gl) }; }
      _off.c.width = _off.c.height = size; var g2 = _off.gl; g2.viewport(0, 0, size, size);
      g2.clearColor(0, 0, 0, 0); g2.clear(g2.COLOR_BUFFER_BIT); setup(g2, _off.prog, design, gem, o.rot != null ? o.rot : 0.35, o.tilt != null ? o.tilt : 0.08, 1, o.bg != null ? o.bg : 0.11); g2.drawArrays(g2.TRIANGLE_STRIP, 0, 4);
      var url = _off.c.toDataURL('image/png'); if (k) _cache[k] = url; return url;
    } catch (e) { console.warn('[gemrender]', e); return null; }
  }
  w.TMGemRender = { view: view, thumb: thumb, gemFromName: gemFromName, GEMS: GEMS, planes: planes };
})(window, document);
