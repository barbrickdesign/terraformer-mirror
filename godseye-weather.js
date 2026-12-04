/* ─────────────────────────────────────────────────────────────────────────────
 * 🌦 GOD'S EYE VIEW — live weather at the plot
 *
 * Current conditions for the plot's real location (Open-Meteo, keyless, CORS; cached 15 min per ~10 km cell
 * so every player looking at the same valley shares one lookup), applied to the scene:
 *   • cloud cover → how many clouds, how low and how grey; overcast dims the sun, softens shadows and
 *     desaturates the sky
 *   • visibility → haze / fog density
 *   • rain, showers, drizzle → falling rain around the camera, wet (darker) ground
 *   • snowfall → drifting snowflakes; snow on the ground → wintry ground, white roofs, snow on conifers
 *   • thunderstorms → lightning flashes
 *   • wind speed + direction → how hard the trees sway and which way, and how fast the clouds drift
 * Data: Open-Meteo.com (CC BY 4.0). Optional RUNTIME_CONFIG.OPEN_METEO_KEY → the commercial endpoint.
 * ───────────────────────────────────────────────────────────────────────────── */
(function (w) {
  'use strict';
  var C = w.Cesium;
  var VARS = 'temperature_2m,relative_humidity_2m,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,snow_depth';
  var TTL = 15 * 60e3;

  var CODES = {
    0: ['Clear sky', '☀'], 1: ['Mainly clear', '🌤'], 2: ['Partly cloudy', '⛅'], 3: ['Overcast', '☁'],
    45: ['Fog', '🌫'], 48: ['Freezing fog', '🌫'],
    51: ['Light drizzle', '🌦'], 53: ['Drizzle', '🌦'], 55: ['Heavy drizzle', '🌧'], 56: ['Freezing drizzle', '🌧'], 57: ['Freezing drizzle', '🌧'],
    61: ['Light rain', '🌦'], 63: ['Rain', '🌧'], 65: ['Heavy rain', '🌧'], 66: ['Freezing rain', '🌧'], 67: ['Freezing rain', '🌧'],
    71: ['Light snow', '🌨'], 73: ['Snow', '🌨'], 75: ['Heavy snow', '❄'], 77: ['Snow grains', '🌨'],
    80: ['Rain showers', '🌦'], 81: ['Rain showers', '🌧'], 82: ['Violent showers', '⛈'], 85: ['Snow showers', '🌨'], 86: ['Heavy snow showers', '❄'],
    95: ['Thunderstorm', '⛈'], 96: ['Thunderstorm & hail', '⛈'], 99: ['Thunderstorm & hail', '⛈'],
  };
  function compass(deg) { return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((deg % 360) + 360) % 360 / 45) % 8]; }

  /** Current weather at lat/lng → normalised object (never rejects; null when unavailable). */
  function fetchWeather(lat, lng) {
    var key = 'gevWx:' + lat.toFixed(1) + ':' + lng.toFixed(1);
    try { var c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (c && Date.now() - c.at < TTL) return Promise.resolve(c.wx); } catch (_) {}
    var RC = w.RUNTIME_CONFIG || {}, host = RC.OPEN_METEO_KEY ? 'https://customer-api.open-meteo.com' : 'https://api.open-meteo.com';
    var url = host + '/v1/forecast?latitude=' + lat.toFixed(4) + '&longitude=' + lng.toFixed(4) + '&current=' + VARS + '&wind_speed_unit=ms&timezone=auto'
      + (RC.OPEN_METEO_KEY ? '&apikey=' + encodeURIComponent(RC.OPEN_METEO_KEY) : '');
    var ctl = w.AbortController ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, 6000);
    return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) { if (!r.ok) throw new Error('weather ' + r.status); return r.json(); }).then(function (j) {
      clearTimeout(to);
      var c = j.current || {}, code = c.weather_code | 0, d = CODES[code] || ['Weather', '🌡'];
      var wx = {
        code: code, label: d[0], icon: d[1], tempC: c.temperature_2m, humidity: c.relative_humidity_2m, isDay: c.is_day === 1,
        cloud: Math.max(0, Math.min(100, c.cloud_cover == null ? 30 : c.cloud_cover)) / 100,
        rain: (c.rain || 0) + (c.showers || 0) + ((code >= 51 && code <= 57) ? Math.max(0.1, c.precipitation || 0) : 0), snow: c.snowfall || 0,   // mm/h · cm/h
        wind: c.wind_speed_10m || 0, gust: c.wind_gusts_10m || c.wind_speed_10m || 0, windFrom: c.wind_direction_10m || 0,
        vis: c.visibility == null ? 24000 : c.visibility, snowDepth: c.snow_depth || 0,
        thunder: code >= 95, fog: code === 45 || code === 48, time: c.time, tz: j.timezone_abbreviation || '',
      };
      if (!wx.rain && ((code >= 61 && code <= 67) || (code >= 80 && code <= 82) || wx.thunder)) wx.rain = code === 65 || code === 82 ? 6 : 1.5;
      if (!wx.snow && ((code >= 71 && code <= 77) || code === 85 || code === 86)) wx.snow = code === 75 || code === 86 ? 2.5 : 0.6;
      wx.text = wx.icon + ' ' + wx.label + (wx.tempC != null ? ' · ' + Math.round(wx.tempC) + '°C / ' + Math.round(wx.tempC * 9 / 5 + 32) + '°F' : '')
        + ' · wind ' + Math.round(wx.wind * 3.6) + ' km/h ' + compass(wx.windFrom) + (wx.gust > wx.wind + 3 ? ' (gusts ' + Math.round(wx.gust * 3.6) + ')' : '');
      try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), wx: wx })); } catch (_) {}
      return wx;
    }).catch(function (e) { clearTimeout(to); console.warn('[GEV] live weather unavailable', e && e.message || e); return null; });
  }

  /* ── particle images (drawn once on a canvas) ── */
  function dropImage() {
    var cv = document.createElement('canvas'); cv.width = 4; cv.height = 48; var g = cv.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 0, 48); gr.addColorStop(0, 'rgba(210,225,240,0)'); gr.addColorStop(0.7, 'rgba(210,225,240,0.75)'); gr.addColorStop(1, 'rgba(235,242,250,0.95)');
    g.fillStyle = gr; g.fillRect(1, 0, 2, 48); return cv;
  }
  function flakeImage() {
    var cv = document.createElement('canvas'); cv.width = cv.height = 16; var g = cv.getContext('2d');
    var gr = g.createRadialGradient(8, 8, 0, 8, 8, 8); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 16, 16); return cv;
  }

  /** Apply the weather to a GodsEyeWorld (sky, light, ground, precipitation, lightning). */
  function apply(world, wx) {
    if (!wx) return;
    var s = world.s, v = world.v, cov = wx.cloud, wet = wx.rain > 0.05, snowing = wx.snow > 0.02, snowGround = wx.snowDepth > 0.03;
    // light: overcast dims the sun and softens shadows; rain darkens further
    var I = 2.0 * (1 - 0.5 * cov - (wet ? 0.12 : 0) - (wx.fog ? 0.15 : 0));
    try { s.light = new C.SunLight({ intensity: Math.max(0.7, I) }); } catch (_) {}
    world._baseLight = Math.max(0.7, I);
    if (s.shadowMap) s.shadowMap.darkness = Math.min(0.9, 0.42 + 0.48 * cov);
    if (s.skyAtmosphere) { s.skyAtmosphere.saturationShift = -0.55 * cov; s.skyAtmosphere.brightnessShift = -0.22 * cov - (wet ? 0.08 : 0); }
    if ('atmosphereSaturationShift' in s.globe) { s.globe.atmosphereSaturationShift = -0.4 * cov; s.globe.atmosphereBrightnessShift = -0.12 * cov; }
    // haze / fog from the real visibility
    s.fog.enabled = true;
    s.fog.density = Math.min(0.0024, Math.max(0.00018, 2.2 / Math.max(300, wx.vis)));
    if ('visualDensityScalar' in s.fog) s.fog.visualDensityScalar = 0.15 + Math.min(0.5, 600 / Math.max(500, wx.vis));
    // ground: wet → darker & richer; snow cover → bright & desaturated
    var base = v.imageryLayers && v.imageryLayers.get(0);
    if (base) {
      world._imgBase = { brightness: snowGround ? 1.28 : wet ? 0.86 : cov > 0.75 ? 0.94 : 1, saturation: snowGround ? 0.45 : wet ? 1.1 : cov > 0.75 ? 0.9 : 1, contrast: snowGround ? 0.9 : wet ? 1.08 : 1 };
      if (snowGround) { base.brightness = 1.28; base.saturation = 0.45; base.contrast = 0.9; }
      else if (wet) { base.brightness = 0.86; base.saturation = 1.1; base.contrast = 1.08; }
      else if (cov > 0.75) { base.brightness = 0.94; base.saturation = 0.9; }
    }
    // precipitation around the camera
    if (wet || snowing) precip(world, wx, snowing && (!wet || wx.snow * 10 > wx.rain));
    if (wx.thunder) lightning(world);
  }

  function precip(world, wx, snow) {
    var s = world.s, cam = s.camera, R = snow ? 55 : 45;
    var amount = snow ? Math.min(1, 0.25 + wx.snow / 2.5) : Math.min(1, 0.2 + wx.rain / 6);
    var rate = (snow ? 2400 : 9000) * amount * (world.mobile ? 0.45 : 1);
    var life = snow ? 9 : 1.4;
    var enu = C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(world.lng, world.lat));
    var to = (wx.windFrom + 180) * Math.PI / 180, ws = Math.min(18, wx.wind) * (snow ? 0.8 : 0.5);
    var windV = C.Matrix4.multiplyByPointAsVector(enu, new C.Cartesian3(Math.sin(to) * ws, Math.cos(to) * ws, 0), new C.Cartesian3());
    var upV = C.Matrix4.multiplyByPointAsVector(enu, new C.Cartesian3(0, 0, 1), new C.Cartesian3());
    var fall = snow ? 1.3 : 11, tmp = new C.Cartesian3();
    var ps = new C.ParticleSystem({
      modelMatrix: C.Matrix4.fromTranslation(cam.positionWC), emitter: new C.SphereEmitter(R),
      image: snow ? flakeImage() : dropImage(), emissionRate: rate, lifetime: life, minimumParticleLife: life * 0.6, maximumParticleLife: life,
      speed: 0.0, imageSize: snow ? new C.Cartesian2(4, 4) : new C.Cartesian2(1.5, 24),   // resized every frame by distance (perspective)
      startColor: snow ? new C.Color(1, 1, 1, 0.9) : new C.Color(0.86, 0.9, 0.96, 0.7), endColor: snow ? new C.Color(1, 1, 1, 0.95) : new C.Color(0.86, 0.9, 0.96, 0.7),
      updateCallback: function (p, dt) {
        C.Cartesian3.multiplyByScalar(upV, -fall, p.velocity);
        C.Cartesian3.add(p.velocity, windV, p.velocity);
        if (snow) { var t = p.age * 1.7 + (p.mass || 0) * 9; C.Cartesian3.add(p.velocity, C.Cartesian3.multiplyByScalar(windV, 0.25 * Math.sin(t), tmp), p.velocity); }
        var d = C.Cartesian3.distance(cam.positionWC, p.position);
        if (snow) { var fs = Math.max(1.5, Math.min(9, 55 / Math.max(1, d))); p.imageSize.x = p.imageSize.y = fs; }
        else { p.imageSize.x = Math.max(1.0, Math.min(2.6, 22 / Math.max(1, d))); p.imageSize.y = Math.max(5, Math.min(70, 700 / Math.max(1, d))); }
        p.endColor.alpha = p.startColor.alpha = d > R ? 0 : (snow ? 0.95 : 0.75) * (1 - d / R * 0.6);
      },
    });
    s.primitives.add(ps); world.parts.push({ prim: ps });
    // the scene clock is often frozen (sun-position slider), so particles run on real time instead
    var lastT = performance.now();
    s.preUpdate.addEventListener(function (sc, time) {
      var now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
      if (time) ps._previousTime = C.JulianDate.addSeconds(time, -dt, ps._previousTime || new C.JulianDate());
    });
    s.preUpdate.addEventListener(function () { ps.modelMatrix = C.Matrix4.fromTranslation(cam.positionWC, ps.modelMatrix); ps.show = world.on && cam.positionCartographic.height - (world.o.groundH || 0) < 4000; });
  }

  function lightning(world) {
    var s = world.s, next = performance.now() + 3000 + Math.random() * 6000, flashEnd = 0, strobe = 0;
    s.preRender.addEventListener(function () {
      var now = performance.now(); if (!world.on || !s.light) return;
      if (now > next) { flashEnd = now + 90 + Math.random() * 140; strobe = Math.random() < 0.5 ? now + 260 : 0; next = now + 5000 + Math.random() * 14000; }
      var on = now < flashEnd || (strobe && now > strobe && now < strobe + 70);
      world._flash = !!on; if (on) s.light.intensity = 7.5;   // between flashes the day/night lighting takes over again
    });
  }

  w.GEVWeather = { fetch: fetchWeather, apply: apply, compass: compass };
})(window);
