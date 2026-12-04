/* ─────────────────────────────────────────────────────────────────────────────
   TerraFormer — "Develop this plot" (graded buildings) and Fuel & running costs.
   Server: game-api/develop.js (prices from the earnings index, gates, upkeep)
           game-api/routes.js GET /fuel/plots (per-plot fuel, upkeep, tank share).
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  function g() { return w.cfgGame || null; }
  function api() { return g() && g()._api; }
  function me() { return g() && g().getPlayer && g().getPlayer(); }
  function toast(m, t) { try { g()._toast(m, t); } catch (_) { alert(m); } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n, dp) { n = Number(n) || 0; var a = Math.abs(n); if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B'; if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M'; if (a >= 1e4) return (n / 1e3).toFixed(1) + 'k'; return n.toLocaleString(undefined, { maximumFractionDigits: dp == null ? 0 : dp }); }
  function sid(s) { return String(s || '').replace(/[^\w\-.]/g, ''); }
  var Energy = '<img src="images/brand/energy-coin-64.webp" alt="Energy" style="width:13px;height:13px;vertical-align:-2px">';
  css();
  function css() {
    if (d.getElementById('tmd-css')) return;
    var s = d.createElement('style'); s.id = 'tmd-css';
    s.textContent = '.tmd{margin-top:12px;font-size:12px;color:#ddd}.tmd-h{display:flex;align-items:center;gap:6px;color:#ffd86b;font-weight:800;font-size:13px;margin-bottom:6px}'
      + '.tmd-chips{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0 8px}.tmd-chip{padding:3px 7px;border-radius:12px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);font-size:10.5px;color:#ccc}.tmd-chip b{color:#ffd86b}'
      + '.tmd-b{display:flex;gap:9px;padding:9px;border-radius:10px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);margin-bottom:7px}.tmd-b.max{border-color:rgba(124,255,155,.35)}'
      + '.tmd-ic{font-size:24px;line-height:1}.tmd-main{flex:1;min-width:0}.tmd-name{font-weight:800;color:#eee}.tmd-pips{display:inline-flex;gap:3px;margin-left:6px;vertical-align:middle}.tmd-pips i{width:16px;height:6px;border-radius:3px;background:rgba(255,255,255,.12)}.tmd-pips i.on{background:linear-gradient(90deg,#c9971c,#ffd86b)}'
      + '.tmd-desc{color:#999;font-size:11px;margin:2px 0 4px}.tmd-now{color:#7cff9b;font-size:11px}.tmd-next{margin-top:5px;padding:6px 7px;border-radius:8px;background:rgba(0,0,0,.25)}'
      + '.tmd-row{display:flex;justify-content:space-between;gap:8px;font-size:11px;padding:1px 0}.tmd-row span:first-child{color:#999}.tmd-row b{color:#eee;text-align:right}'
      + '.tmd-lock{color:#ffb36b;font-size:11px;margin-top:4px}.tmd-bar{height:5px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden;margin-top:3px}.tmd-bar i{display:block;height:100%;background:#9cc8ff}'
      + '.tmd-btn{margin-top:6px;width:100%;padding:8px;font-size:12px}.tmd-note{color:#888;font-size:10.5px;line-height:1.45;margin:4px 0 8px}.tmd a{color:#9cc8ff;cursor:pointer}'
      + '#tmd-fuel{position:fixed;inset:0;z-index:100700;background:rgba(0,0,0,.75);display:flex;align-items:flex-start;justify-content:center;padding:max(12px,env(safe-area-inset-top)) 10px 10px}'
      + '#tmd-fuel>div{width:min(620px,100%);max-height:calc(var(--cfg-vh,1vh) * 100 - 24px);overflow:auto;background:#0b0f16;border:1px solid rgba(0,200,100,.4);border-radius:14px;color:#ddd;font:12px/1.5 system-ui;padding:14px 16px}'
      + '#tmd-fuel h3{margin:0;color:#7cff9b;font-size:15px}.tmd-kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:10px 0}.tmd-kpi div{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:8px;padding:7px;text-align:center}.tmd-kpi b{display:block;font-size:15px;color:#ffd86b}.tmd-kpi span{font-size:10px;color:#999}'
      + '.tmd-t{width:100%;border-collapse:collapse;font-size:11px}.tmd-t th{color:#999;font-weight:600;text-align:right;padding:4px;border-bottom:1px solid rgba(255,255,255,.1)}.tmd-t th:first-child,.tmd-t td:first-child{text-align:left}.tmd-t td{padding:5px 4px;text-align:right;border-bottom:1px solid rgba(255,255,255,.05)}'
      + '.tmd-neg{color:#ff8a80}.tmd-pos{color:#7cff9b}@media(max-width:520px){.tmd-kpi{grid-template-columns:repeat(2,1fr)}.tmd-hide{display:none}}';
    (d.head || d.documentElement).appendChild(s);
  }
  function row(k, v) { return '<div class="tmd-row"><span>' + k + '</span><b>' + v + '</b></div>'; }
  var ROMAN = ['', 'I', 'II', 'III'];

  /* ── Develop this plot ── */
  function develop(plotId, mount) {
    if (typeof mount === 'string') mount = d.getElementById(mount);
    var p = me(); if (!mount || !api()) return;
    var pid = sid(plotId);
    mount.innerHTML = '<div class="tmd"><span class="cfg-spinner"></span> Loading development…</div>';
    api().get('/plot/' + encodeURIComponent(pid) + '/develop' + (p ? '?userId=' + encodeURIComponent(p.userId) : '')).then(function (r) {
      var S = r.summary || {}, I = S.index || {}, B = r.buildings || [], own = !!S.owner;
      var h = '<div class="tmd"><div class="tmd-h">🏗️ Develop this plot</div>' + (own && r.progress ? tracker(r.progress) : '')
        + '<div class="tmd-chips"><span class="tmd-chip">Idle <b>+' + Math.round((S.boosts.idle || 0) * 100) + '%</b></span><span class="tmd-chip">Digging <b>+' + Math.round((S.boosts.active || 0) * 100) + '%</b></span>'
        + '<span class="tmd-chip">Reserve <b>+' + Math.round((S.boosts.reserve || 0) * 100) + '%</b></span><span class="tmd-chip">Upkeep <b>' + fmt(S.upkeepPerDay) + '/day</b></span><span class="tmd-chip">Work done <b>' + fmt(S.work) + '</b></span></div>'
        + (own && S.owner ? '<div class="tmd-note">This plot makes about <b style="color:#ffd86b">' + fmt(S.owner.grossPerDay) + '</b> gold/day with your setup, minus <b>' + fmt(S.owner.fuelPerDay) + '</b> fuel & upkeep' + (S.owner.autoMining ? '' : ' — <span style="color:#ffb36b">it isn\'t auto-mining yet, so buildings earn nothing until it is</span>') + '.</div>' : '')
        + '<div class="tmd-note">Each step also needs enough <b>work on this plot</b> (gold mined here plus 3D ore). Prices follow the game\'s earnings index: the average plot nets <b>' + fmt(I.idlePerPlotDay) + '</b> gold/day, and this ' + esc((r.plotType || '') || 'plot') + ' type weighs ×' + (I.typeWeight || 1) + '. They are sized so an average plot pays back in about ' + (I.paybackTarget || 90) + ' days; rich ground pays back faster, poor ground slower. Most of the cost is Energy at the 7-day rate (1 Energy ≈ ' + fmt(I.goldPerTm7d, 2) + ' gold), and that Energy goes back to the reward treasury.</div>';
      B.forEach(function (b) {
        var pips = '<span class="tmd-pips">' + [1, 2, 3].map(function (k) { return '<i class="' + (b.grade >= k ? 'on' : '') + '"></i>'; }).join('') + '</span>';
        h += '<div class="tmd-b' + (b.grade >= b.maxGrade ? ' max' : '') + '"><div class="tmd-ic">' + b.icon + '</div><div class="tmd-main">'
          + '<div><span class="tmd-name">' + esc(b.name) + (b.grade ? ' ' + ROMAN[b.grade] : '') + '</span>' + pips + '</div>'
          + '<div class="tmd-desc">' + esc(b.desc) + '</div>'
          + (b.grade ? '<div class="tmd-now">Now: +' + Math.round(b.now.idle * 100) + '% idle' + (b.now.active ? ' · +' + Math.round(b.now.active * 100) + '% digging' : '') + (b.now.reserve ? ' · +' + Math.round(b.now.reserve * 100) + '% reserve' : '') + ' · fuel ' + fmt(b.upkeepPerDay) + '/day</div>'
            + (b.materialsPerDay && b.materialsPerDay.length ? '<div class="tmd-now" style="color:' + (b.short ? '#ff9a7a' : '#9cc8ff') + '">🧱 Uses ' + b.materialsPerDay.map(function (m) { return m.icon + ' ' + matQty(m.qty) + ' ' + esc(m.name); }).join(' + ') + ' a day' + (b.short ? ' — <b>short of materials: running at half boost</b>' : '') + '</div>' : '') : '');
        if (b.next && b.next.current === false) {
          // later on the ladder: nothing to do here until the steps before it are finished
          h += '<div class="tmd-next" style="opacity:.75"><div style="color:#aaa;font-weight:700;font-size:11px">🔒 Step ' + b.next.step + ' of 15 · ' + (b.grade ? 'grade ' : 'build grade ') + b.next.gradeName + ' — unlocks after <b style="color:#ffd86b">' + esc(b.next.needPrev || 'the step before it') + '</b></div>'
            + '<div class="tmd-note" style="margin:3px 0 0">Will add +' + b.next.addsIdlePct + '% idle' + (b.next.addsActivePct ? ' · +' + b.next.addsActivePct + '% digging' : '') + (b.next.addsReservePct ? ' · +' + b.next.addsReservePct + '% reserve' : '') + '. The ladder goes strictly in order, one step at a time.</div></div>';
        } else if (b.next) {
          var n = b.next, workPct = n.needWork ? Math.min(100, n.workNow / n.needWork * 100) : 100;
          var ck = function (ok, txt) { return '<div style="font-size:11px;color:' + (ok ? '#7cff9b' : '#ffb36b') + '">' + (ok ? '✅ ' : '⬜ ') + txt + '</div>'; };
          var gates = '<div style="margin:3px 0 4px;padding:4px 6px;border-radius:6px;background:rgba(255,255,255,.04)">'
            + (n.needPrev ? ck(false, n.needPrev + ' first (the ladder goes in order)') : (b.id !== 'assay_shack' && !b.grade ? ck(true, 'previous building complete') : ''))
            + ck(n.haveLevel == null || n.haveLevel >= n.needLevel, 'Owner level ' + n.needLevel + ' or higher' + (n.haveLevel != null ? (n.ownerIsViewer ? ' — you\'re level ' + n.haveLevel : ' — the owner is level ' + n.haveLevel) : ''))
            + ck(n.haveCamp >= n.needCamp, '3D camp level ' + n.needCamp + ' on this plot (now ' + n.haveCamp + ')' + (n.campKnown ? '' : ' — open this plot\'s 3D camp to start it'))
            + ck(n.haveWorkers >= n.needWorkers, n.needWorkers + ' workers hired in this camp (now ' + n.haveWorkers + ')')
            + (n.needHouses ? ck(n.haveHouses >= n.needHouses, n.needHouses + ' bunkhouse' + (n.needHouses > 1 ? 's' : '') + ' built in this plot\'s 3D camp — talk to the 🚂 Train Conductor (now ' + n.haveHouses + ')') : '')
            + (n.needWork ? ck(n.workNow >= n.needWork, fmt(n.needWork) + ' gold of work done on this plot (' + fmt(n.workNow) + ')') : '')
            + '</div>';
          h += '<div class="tmd-next"><div style="color:#ffd86b;font-weight:700;font-size:11px;margin-bottom:3px">Step ' + n.step + ' of 15 · ' + (b.grade ? 'Upgrade to grade ' : 'Build grade ') + n.gradeName + '</div>' + gates
            + row('Adds', '+' + n.addsIdlePct + '% idle' + (n.addsActivePct ? ' · +' + n.addsActivePct + '% digging' : '') + (n.addsReservePct ? ' · +' + n.addsReservePct + '% reserve' : ''))
            + row('Cost', fmt(n.gold) + ' 💰 + ' + fmt(n.tm) + ' ' + Energy + ' <span style="color:#888;font-weight:400">(≈' + fmt(n.value) + ' gold)</span>')
            + row('Upkeep added', '+' + fmt(n.upkeepPerDay) + ' gold/day while auto-mined')
            + (own ? row('Pays back', n.ownerPaybackDays ? '<span class="' + (n.ownerPaybackDays <= 120 ? 'tmd-pos' : n.ownerPaybackDays > 300 ? 'tmd-neg' : '') + '">≈ ' + fmt(n.ownerPaybackDays) + ' days on your setup</span>' : '<span class="tmd-neg">not on your current setup</span>') : '')
            + row('Average plot', n.avgPaybackDays ? '≈ ' + fmt(n.avgPaybackDays) + ' days' : '—')
            + (n.needWork ? '<div class="tmd-row"><span>Work on this plot</span><b>' + fmt(n.workNow) + ' / ' + fmt(n.needWork) + '</b></div><div class="tmd-bar"><i style="width:' + workPct + '%"></i></div>' : '')
            + (b.locked ? '<div class="tmd-lock">🔒 Needs ' + esc(b.locked) + '</div>' : '')
            + (own && !b.locked ? (function () {
                var pl = me() || {}, shortG = Math.max(0, n.gold - Math.floor(pl.gold || 0)), shortE = Math.max(0, n.tm - Math.floor(Number(pl.arayaEnergyBalance) || 0));
                if (shortG || shortE) return '<div class="tmd-lock">✅ Every requirement is met — you just need ' + (shortG ? fmt(shortG) + ' more gold' : '') + (shortG && shortE ? ' and ' : '') + (shortE ? fmt(shortE) + ' more Energy' : '') + ' to build.</div>';
                return '<button class="cfg-btn green tmd-btn" data-build="' + esc(b.id) + '">' + (b.grade ? '⬆️ Upgrade to ' : '🏗️ Build ') + n.gradeName + ' — ' + fmt(n.gold) + ' 💰 + ' + fmt(n.tm) + ' Energy</button>';
              })() : '')
            + (n.kit ? kitHtml(b, n, own) : '')
            + '</div>';
        } else h += '<div class="tmd-now" style="margin-top:4px">✅ Fully developed (grade III)</div>';
        h += '</div></div>';
      });
      h = h.replace('<div class="tmd-note">Each step also needs', '<div class="tmd-note"><b>The development ladder (15 steps, strictly in order):</b> Assay Shack I → II → III, then Miners\' Bunkhouse I → III, Stamp Mill, Headframe & Hoist and Processing Plant. Each step needs your player level, this plot\'s <b>3D camp level</b> and a crew of <b>workers hired in its camp</b> (the Miners\' Bunkhouse also needs bunkhouses built at the camp\'s Train Conductor), so work the camp to grow the claim. Each step also needs');
      h += '<div class="tmd-note">Buildings are permanent and stay with the plot when it is sold. Their upkeep (0.15% of their cost a day) only runs while the plot is auto-mined: one third as fuel from your tank, two thirds as <b>materials</b> (coal, clay, iron, bars, reagents…) from your Market Vault. A building more than a day behind on materials runs at half its boost until restocked. On worked-out or poor ground buildings can cost more than they bring in, so build where the reserve is deep. <a data-fuel>⛽ Fuel & running costs</a> · <a data-sup>🧱 Supplies</a></div></div>';
      mount.innerHTML = h;
      mount.querySelectorAll('[data-build]').forEach(function (bt) { bt.onclick = function () { build(pid, bt.dataset.build, mount, B); }; });
      var f = mount.querySelector('[data-fuel]'); if (f) f.onclick = function () { fuel(pid); };
      var su = mount.querySelector('[data-sup]'); if (su) su.onclick = function () { supplies(pid); };
      mount.querySelectorAll('[data-kit]').forEach(function (bt) { bt.onclick = function () { build(pid, bt.dataset.kit, mount, B, true); }; });
    }).catch(function (e) { mount.innerHTML = '<div class="tmd tmd-note">Could not load development: ' + esc(e && e.message || e) + '</div>'; });
  }
  /* ── The progress tracker: where this plot is on the 15-step ladder and exactly what the next unlock needs ── */
  var REQ_ICON = { prev: '🏗️', level: '⭐', camp: '⛏️', workers: '👷', houses: '🏠', work: '🪨', gold: '💰', energy: '⚡' };
  function bar(pct, col) { return '<div style="height:7px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden"><i style="display:block;height:100%;width:' + Math.max(0, Math.min(100, pct)) + '%;background:' + (col || 'linear-gradient(90deg,#c9971c,#ffd86b)') + '"></i></div>'; }
  function tracker(L) {
    var segs = '<div style="display:flex;gap:2px;margin:4px 0 2px">' + Array.apply(null, Array(L.total)).map(function (_, i) { var bi = Math.floor(i / 3); return '<span title="' + ['Assay Shack', 'Miners\' Bunkhouse', 'Stamp Mill', 'Headframe & Hoist', 'Processing Plant'][bi] + ' ' + ['I', 'II', 'III'][i % 3] + '" style="flex:1;height:9px;border-radius:2px;' + (i % 3 === 0 && i ? 'margin-left:4px;' : '') + 'background:' + (i < L.done ? 'linear-gradient(90deg,#c9971c,#ffd86b)' : (L.next && i === L.done ? 'rgba(124,255,155,.45)' : 'rgba(255,255,255,.1)')) + '"></span>'; }).join('') + '</div>'
      + '<div style="display:flex;justify-content:space-between;font-size:10px;color:#888"><span>⚗️ Shack</span><span>🛏️ Bunkhouse</span><span>🏭 Mill</span><span>🏗️ Headframe</span><span>🏨 Plant</span></div>';
    var h = '<div style="border:1px solid rgba(124,255,155,.35);border-radius:12px;padding:10px;margin:6px 0 10px;background:linear-gradient(135deg,rgba(124,255,155,.07),rgba(0,0,0,.15))">'
      + '<div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap"><b style="color:#7cff9b">🧭 Plot progress</b><span style="font-size:11px;color:#ccc">' + L.done + ' of ' + L.total + ' steps · ' + L.pct + '%</span></div>' + segs;
    if (L.complete) return h + '<div style="margin-top:6px;color:#7cff9b;font-weight:700">🏆 Fully developed — every building at grade III.</div></div>';
    var N = L.next;
    h += '<div style="margin-top:8px;display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap"><b style="color:#ffd86b">Next unlock: ' + N.icon + ' ' + esc(N.name) + ' ' + N.gradeName + ' <span style="color:#888;font-weight:400">(step ' + N.step + ')</span></b><span style="font-size:11px;color:' + (L.ready ? '#7cff9b' : '#ccc') + '">' + (L.ready ? '✅ ready to build!' : N.metCount + ' of ' + N.req.length + ' done') + '</span></div>'
      + bar(N.reqPct, L.ready ? '#7cff9b' : null)
      + '<div style="font-size:11px;color:#9cc8ff;margin:4px 0">Brings +' + N.adds.idlePct + '% idle mining' + (N.adds.activePct ? ' · +' + N.adds.activePct + '% digging' : '') + (N.adds.reservePct ? ' · +' + N.adds.reservePct + '% reserve' : '') + ' · about +' + fmt(N.valueAdd) + ' gold of plot value</div>';
    h += N.req.map(function (q) {
      var num = (q.key === 'prev') ? (q.met ? 'done' : 'not yet') : fmt(Math.min(q.have, q.need)) + ' / ' + fmt(q.need);
      return '<div style="margin-top:5px"><div style="display:flex;justify-content:space-between;gap:6px;font-size:11.5px"><span>' + (q.met ? '✅' : '⬜') + ' ' + (REQ_ICON[q.key] || '•') + ' ' + esc(q.label) + '</span><b style="color:' + (q.met ? '#7cff9b' : '#ffd86b') + '">' + num + '</b></div>'
        + (q.met ? '' : bar(q.pct, q.pct >= 75 ? '#ffd86b' : '#ff9a7a') + '<div style="font-size:10px;color:#999;margin-top:1px">' + esc(q.hint || '') + '</div>') + '</div>';
    }).join('');
    if (N.focus) h += '<div style="margin-top:8px;padding:6px 8px;border-radius:8px;background:rgba(255,179,107,.1);border:1px solid rgba(255,179,107,.35);font-size:11.5px">🎯 <b>Focus next:</b> ' + esc(N.focus.label) + ' (' + N.focus.pct + '% there). ' + esc(N.focus.hint || '') + '</div>';
    return h + '</div>';
  }
  /** Compact version for lists (Mine tab plot cards). */
  function ladderMini(L) {
    if (!L) return '';
    var h = '<div style="margin:6px 0 2px"><div style="display:flex;justify-content:space-between;font-size:10.5px;color:#aaa"><span>🧭 Development ' + L.done + '/' + L.total + '</span><span>' + (L.complete ? '🏆 complete' : L.ready ? '<b style="color:#7cff9b">✅ next unlock ready</b>' : (L.next ? L.next.metCount + '/' + L.next.reqCount + ' for ' + esc(L.next.name) + ' ' + L.next.gradeName : '')) + '</span></div>'
      + bar(L.pct) + '</div>';
    if (!L.complete && L.next && L.next.focus) h += '<div style="font-size:10.5px;color:#ffb36b">🎯 ' + esc(L.next.focus.label) + ': ' + fmt(Math.min(L.next.focus.have, L.next.focus.need)) + ' / ' + fmt(L.next.focus.need) + '</div>';
    return h;
  }
  function matQty(q) { q = Number(q) || 0; return q >= 10 ? Math.round(q) : q >= 1 ? q.toFixed(1) : q.toFixed(2); }
  function kitHtml(b, n, own) {
    var k = n.kit, have = k.haveAll;
    return '<div style="margin-top:7px;padding:6px 7px;border-radius:8px;border:1px dashed rgba(156,200,255,.35);background:rgba(40,70,110,.12)">'
      + '<div style="color:#9cc8ff;font-weight:700;font-size:11px">🧱 Or build with a materials kit — quicker & cheaper</div>'
      + '<div style="display:flex;flex-wrap:wrap;gap:4px;margin:4px 0">' + k.items.map(function (x) { var ok = x.have >= x.qty; return '<span class="tmd-chip" style="border-color:' + (ok ? 'rgba(124,255,155,.4)' : 'rgba(255,154,122,.45)') + '">' + x.icon + ' ' + esc(x.name) + ' <b style="color:' + (ok ? '#7cff9b' : '#ff9a7a') + '">' + fmt(x.have) + '/' + fmt(x.qty) + '</b></span>'; }).join('') + '</div>'
      + row('Price with kit', fmt(k.gold) + ' 💰 + ' + fmt(k.tm) + ' ' + Energy + ' <span style="color:#7cff9b;font-weight:400">(saves ' + fmt(n.gold - k.gold) + ' 💰 + ' + fmt(n.tm - k.tm) + ' Energy)</span>')
      + row('Work needed', fmt(k.needWork) + ' <span style="color:#7cff9b;font-weight:400">(half)</span>')
      + (k.locked ? '<div class="tmd-lock">🔒 Needs ' + esc(k.locked) + '</div>' : '')
      + (!have ? '<div class="tmd-note" style="margin:4px 0 0">Ship these from your 3D camps (Bank → Ship to Market Vault) or buy them from other players in Market → Buy.</div>' : '')
      + (own && !k.locked ? '<button class="cfg-btn tmd-btn" ' + (have ? '' : 'disabled style="opacity:.5" ') + 'data-kit="' + esc(b.id) + '">🧱 Build ' + n.gradeName + ' with materials — ' + fmt(k.gold) + ' 💰 + ' + fmt(k.tm) + ' Energy</button>' : '')
      + '</div>';
  }
  function build(pid, id, mount, B, useKit) {
    var p = me(); if (!p) return;
    var b = B.find(function (x) { return x.id === id; }); if (!b || !b.next) return;
    var n = b.next, k = useKit ? n.kit : null, gold = k ? k.gold : n.gold, tm = k ? k.tm : n.tm;
    if (!confirm((b.grade ? 'Upgrade ' : 'Build ') + b.name + ' to grade ' + n.gradeName + ' for ' + gold.toLocaleString() + ' gold + ' + tm.toLocaleString() + ' Energy' + (k ? ' + materials (' + k.items.map(function (x) { return x.qty + '× ' + x.name; }).join(', ') + ')' : '') + '?\n\nIt adds ' + n.upkeepPerDay.toLocaleString() + ' gold/day of upkeep while the plot is auto-mined (fuel + materials). Buildings are permanent and stay with the plot.')) return;
    api().post('/plot/develop', { userId: p.userId, plotId: pid, buildingId: id, useKit: !!useKit }).then(function (r) {
      if (r.gold != null) p.gold = r.gold; if (r.tm != null) p.arayaEnergyBalance = r.tm;
      try { g()._syncPlayer(); } catch (_) {}
      toast(r.message || 'Built!', 'success'); try { g()._ladderReset && g()._ladderReset(); } catch (_) {} develop(pid, mount);
      try { g()._refreshPlotValue && g()._refreshPlotValue(pid); } catch (_) {}
    }).catch(function (e) { toast(e.message || 'Could not build', 'error'); });
  }

  /* ── Fuel & running costs ── */
  function fuel(onlyPlot) {
    var p = me(); if (!p || !api()) return;
    var old = d.getElementById('tmd-fuel'); if (old) old.remove();
    var el = d.createElement('div'); el.id = 'tmd-fuel';
    el.innerHTML = '<div><div style="display:flex;align-items:center"><h3 style="flex:1">⛽ Fuel & running costs</h3><button class="cfg-btn" data-x style="padding:5px 11px;margin-right:6px;font-weight:800">⬅ Back</button><button class="cfg-close-btn" data-x>✕</button></div><div data-b style="margin-top:8px"><span class="cfg-spinner"></span> Loading…</div></div>';
    d.body.appendChild(el);
    el.onclick = function (e) { if (e.target === el || e.target.hasAttribute('data-x')) el.remove(); };
    api().get('/fuel/plots?userId=' + encodeURIComponent(p.userId)).then(function (r) {
      var T = r.totals || {}, rows = r.plots || [], one = onlyPlot ? rows.find(function (x) { return x.plotId === onlyPlot; }) : null;
      var hrs = T.hoursLeft, hTxt = hrs == null ? '—' : hrs >= 48 ? Math.round(hrs / 24) + ' days' : hrs.toFixed(1) + ' h';
      var h = '<div class="tmd-kpi"><div><b>' + fmt(r.tank) + '</b><span>Fuel in tank (gold)</span></div><div><b>' + fmt(T.burnPerHour, 1) + '</b><span>Burn / hour (all plots)</span></div><div><b>' + hTxt + '</b><span>Tank lasts</span></div>'
        + '<div><b class="' + (T.netPerDay >= 0 ? 'tmd-pos' : 'tmd-neg') + '">' + fmt(T.netPerDay) + '</b><span>Net idle gold / day</span></div></div>'
        + '<div class="tmd-note">Each auto-mined plot burns the <b>fuel</b> for your tool (' + esc(r.tool.name) + ': ' + fmt(r.tool.fuelPerHour, 1) + ' gold/hour; bigger tools dig faster and burn more) plus <b>upkeep</b> for its buildings. All plots share one tank; each one\'s share is shown below. '
        + (r.autoRefuel ? 'Auto-upkeep is <b style="color:#7cff9b">on</b>: 24 hours of fuel are bought from your gold whenever the tank runs dry.' : 'Auto-upkeep is <b style="color:#ffb36b">off</b>: when the tank runs dry, auto-mining pauses.')
        + ' If the tank runs dry, <b>plots with investors keep running on their company\'s capital</b>.</div>';
      if (one) {
        h += '<div style="border:1px solid rgba(255,215,0,.3);border-radius:10px;padding:9px;margin-bottom:10px"><div style="color:#ffd86b;font-weight:800;margin-bottom:4px">📍 ' + esc(one.region || one.plotId) + ' <span style="color:#888;font-weight:400">' + esc(one.plotId) + '</span></div>'
          + row('Auto-mining', one.autoMining ? '<span class="tmd-pos">on</span>' : '<span style="color:#888">off — burns nothing</span>')
          + row('Fuel (tool)', fmt(one.fuelPerHour, 2) + ' gold/hour') + row('Building upkeep', fmt(one.upkeepPerHour, 2) + ' gold/hour')
          + row('Running cost', '<b>' + fmt(one.burnPerDay) + ' gold/day</b>') + row('Earns (gross)', fmt(one.grossPerDay) + ' gold/day')
          + row('Net', '<span class="' + (one.netPerDay >= 0 ? 'tmd-pos' : 'tmd-neg') + '">' + fmt(one.netPerDay) + ' gold/day</span>')
          + row('Its share of the tank', one.autoMining ? fmt(one.tankShare) + ' gold' : '—')
          + row('Ground reserve', one.reservePct != null ? one.reservePct + '% · ≈' + fmt(one.idleDaysLeft) + ' days of idle mining left' : '—')
          + (one.investorBackup ? row('Investor backup', fmt(one.investorBackup.capital) + ' capital · fuel paid today ' + fmt(one.investorBackup.fuelPaidToday)) : row('Investor backup', '<span style="color:#888">none — no investors</span>'))
          + (one.netPerDay < 0 && one.autoMining ? '<div class="tmd-lock">⚠️ This plot costs more to run than it earns right now. Switch it off, use a cheaper tool, or let investors\' capital boost it.</div>' : '') + '</div>';
      }
      h += '<div style="display:flex;gap:6px;margin:0 0 8px"><button class="cfg-btn green" style="flex:1;padding:8px" data-amall>⛏️ Auto-mine all plots</button><button class="cfg-btn" style="flex:1;padding:8px" data-add2>➕ Add fuel</button></div>';
      h += '<table class="tmd-t"><thead><tr><th>Plot</th><th>Auto</th><th class="tmd-hide">Fuel/h</th><th class="tmd-hide">Upkeep/h</th><th>Cost/day</th><th>Earns/day</th><th>Net/day</th><th class="tmd-hide">Tank share</th><th>Reserve</th></tr></thead><tbody>'
        + rows.map(function (x) {
          return '<tr' + (onlyPlot === x.plotId ? ' style="background:rgba(255,215,0,.07)"' : '') + '><td>' + esc((x.region || '').slice(0, 18) || x.plotId.slice(-10)) + (x.investorBackup ? ' 🏢' : '') + '</td><td>' + (x.autoMining ? '✅' : '—') + '</td>'
            + '<td class="tmd-hide">' + fmt(x.fuelPerHour, 1) + '</td><td class="tmd-hide">' + fmt(x.upkeepPerHour, 1) + '</td><td>' + fmt(x.burnPerDay) + '</td><td>' + fmt(x.grossPerDay) + '</td>'
            + '<td class="' + (x.netPerDay >= 0 ? 'tmd-pos' : 'tmd-neg') + '">' + fmt(x.netPerDay) + '</td><td class="tmd-hide">' + (x.autoMining ? fmt(x.tankShare) : '—') + '</td><td>' + (x.reservePct != null ? x.reservePct + '%' : '—') + '</td></tr>';
        }).join('') + '</tbody></table>'
        + '<div class="tmd-note" style="margin-top:8px">🏢 = has investors (their capital boosts output and covers fuel if your tank is empty). Totals: ' + T.autoMining + ' of ' + T.plots + ' plots auto-mining · gross ' + fmt(T.grossPerDay) + ' − running costs ' + fmt(T.burnPerDay) + ' = net ' + fmt(T.netPerDay) + ' gold/day.</div>'
        + '<div style="display:flex;gap:6px;margin-top:8px"><button class="cfg-btn green" style="flex:1;padding:8px" data-add>➕ Add fuel</button><button class="cfg-btn" style="flex:1;padding:8px" data-am>⚡ Auto-mining</button></div>';
      el.querySelector('[data-b]').innerHTML = h;
      el.querySelector('[data-add]').onclick = el.querySelector('[data-am]').onclick = function () { el.remove(); try { g()._showPanel('auto-mine'); } catch (_) {} };
      el.querySelector('[data-add2]').onclick = function () { el.remove(); try { g()._showPanel('auto-mine'); } catch (_) {} };
      el.querySelector('[data-amall]').onclick = function () { try { g()._autoMineAll(true); } catch (_) {} setTimeout(function () { el.remove(); fuel(onlyPlot); }, 1500); };
    }).catch(function (e) { el.querySelector('[data-b]').textContent = 'Could not load: ' + (e && e.message || e); });
  }
  /* ── Supplies: what your buildings use, how long your vault lasts, auto-supply ── */
  function supplies(onlyPlot) {
    var p = me(); if (!p || !api()) return;
    var old = d.getElementById('tmd-fuel'); if (old) old.remove();
    var el = d.createElement('div'); el.id = 'tmd-fuel';
    el.innerHTML = '<div><div style="display:flex;align-items:center"><h3 style="flex:1">🧱 Plot supplies</h3><button class="cfg-btn" data-x style="padding:5px 11px;margin-right:6px;font-weight:800">⬅ Back</button><button class="cfg-close-btn" data-x>✕</button></div><div data-b style="margin-top:8px"><span class="cfg-spinner"></span> Loading…</div></div>';
    d.body.appendChild(el);
    el.onclick = function (e) { if (e.target === el || e.target.hasAttribute('data-x')) el.remove(); };
    function load() {
      api().get('/supply?userId=' + encodeURIComponent(p.userId)).then(function (r) {
        var R = r.rules || {}, A = r.autoSupply || {}, N = r.needs || [];
        var costDay = N.reduce(function (t, x) { return t + (x.costGoldPerDay || 0); }, 0);
        var minDays = N.length ? Math.min.apply(null, N.map(function (x) { return x.daysCovered == null ? 1e9 : x.daysCovered; })) : null;
        var h = '<div class="tmd-kpi"><div><b>' + N.length + '</b><span>Materials used</span></div><div><b>≈' + fmt(costDay) + '</b><span>Gold value / day</span></div><div><b class="' + (minDays != null && minDays < 3 ? 'tmd-neg' : 'tmd-pos') + '">' + (minDays == null || minDays >= 1e9 ? '—' : minDays + ' d') + '</b><span>Vault lasts (shortest)</span></div><div><b class="' + (r.shortPlots ? 'tmd-neg' : 'tmd-pos') + '">' + (r.shortPlots || 0) + '</b><span>Plots short</span></div></div>'
          + (R.graceUntil ? '<div class="tmd-note" style="color:#ffd86b">⏳ New: buildings start needing materials. Until <b>' + new Date(R.graceUntil).toLocaleDateString() + '</b> nothing runs short. Stock up your vault or switch on Auto-supply before then.</div>' : '')
          + '<div class="tmd-note">Your buildings use materials while their plots are auto-mined: ' + R.matUpkeepPct + '% of their cost a day, taken from your <b>Market Vault</b>. Quantities follow catalog values, so mining your own saves you buying them. A building more than ' + R.graceDays + ' day behind runs at <b>' + Math.round((R.shortFactor || 0.5) * 100) + '%</b> of its boost; at most ' + R.backlogDays + ' days of materials can pile up.</div>'
          + '<div style="border:1px solid rgba(156,200,255,.3);border-radius:10px;padding:9px;margin-bottom:10px"><div style="display:flex;align-items:center;gap:8px"><b style="flex:1;color:#9cc8ff">🛒 Auto-supply</b>'
          + '<select data-cur class="cfg-input" style="width:auto;margin:0;padding:4px;font-size:11px"><option value="gold"' + (A.currency !== 'any' ? ' selected' : '') + '>Pay in gold</option><option value="any"' + (A.currency === 'any' ? ' selected' : '') + '>Gold or Energy</option></select>'
          + '<button class="cfg-btn ' + (A.on ? 'green' : '') + '" data-auto style="padding:5px 10px;font-size:11px">' + (A.on ? 'On' : 'Off') + '</button></div>'
          + '<div class="tmd-note" style="margin:4px 0 0">When your vault runs short, buy the missing units from other players\' listings at up to ' + R.autoMaxMult + '× fair value. ' + (A.on ? 'It is <b style="color:#7cff9b">on</b>.' : 'It is off — short buildings wait for you to restock.') + '</div>'
          + ((r.autoSupplyLog || []).length ? '<div class="tmd-note" style="margin:4px 0 0">Recent: ' + r.autoSupplyLog.slice(0, 5).map(function (x) { return x.qty + '× ' + esc(x.id) + ' (' + (x.gold ? fmt(x.gold) + ' 💰' : '') + (x.tm ? ' ' + fmt(x.tm, 2) + ' Energy' : '') + ')'; }).join(' · ') + '</div>' : '') + '</div>';
        h += N.length ? '<table class="tmd-t"><thead><tr><th>Material</th><th>Per day</th><th>In vault</th><th>Lasts</th><th class="tmd-hide">Market ≈</th></tr></thead><tbody>' + N.map(function (x) {
          return '<tr><td>' + x.icon + ' ' + esc(x.name) + '</td><td>' + matQty(x.perDay) + '</td><td>' + fmt(x.have) + '</td><td class="' + (x.daysCovered != null && x.daysCovered < 3 ? 'tmd-neg' : 'tmd-pos') + '">' + (x.daysCovered == null ? '—' : x.daysCovered + ' d') + '</td><td class="tmd-hide">' + fmt(x.fairTm, 2) + ' Energy</td></tr>'; }).join('') + '</tbody></table>'
          : '<div class="tmd-note">None of your auto-mined plots has buildings yet.</div>';
        var P = (r.plots || []).filter(function (x) { return x.short.length || x.plotId === onlyPlot; });
        if (P.length) h += '<div style="margin-top:10px;color:#ffd86b;font-weight:700">Plots</div>' + P.map(function (x) {
          return '<div style="border:1px solid rgba(255,255,255,.08);border-radius:8px;padding:7px;margin-top:6px"><b>' + esc(x.region || x.plotId) + '</b> <span style="color:#888">' + esc(x.plotId) + '</span>' + (x.running ? '' : ' <span style="color:#888">(not auto-mined — uses nothing)</span>')
            + x.buildings.map(function (b) { return '<div class="tmd-row"><span>' + b.icon + ' ' + esc(b.name) + (b.short ? ' <b style="color:#ff9a7a">short</b>' : '') + '</span><b>' + b.perDay.map(function (m) { return m.icon + ' ' + matQty(m.qty) + (m.owed >= 1 ? ' <span style="color:#ff9a7a">(owes ' + matQty(m.owed) + ')</span>' : ''); }).join(' ') + '</b></div>'; }).join('')
            + (x.short.length ? '<button class="cfg-btn green tmd-btn" data-restock="' + esc(x.plotId) + '">🧱 Pay what\'s owed from my vault</button>' : '') + '</div>'; }).join('');
        h += '<div class="tmd-note" style="margin-top:8px">Get materials by mining them in your 3D camps (Bank → Ship to Market Vault), smelting bars at the furnace, or buying from other players in Market → Buy. Bring a <b>materials kit</b> when you build and you pay less Energy/gold and need half the work.</div>';
        el.querySelector('[data-b]').innerHTML = h;
        var set = function (on) { api().post('/supply/auto', { userId: p.userId, on: on, currency: el.querySelector('[data-cur]').value }).then(function (x) { toast(x.message, 'success'); load(); }).catch(function (e) { toast(e.message, 'error'); }); };
        el.querySelector('[data-auto]').onclick = function () { set(!A.on); };
        el.querySelector('[data-cur]').onchange = function () { if (A.on) set(true); };
        el.querySelectorAll('[data-restock]').forEach(function (bt) { bt.onclick = function () { api().post('/supply/restock', { userId: p.userId, plotId: bt.dataset.restock }).then(function (x) { toast(x.message, x.paid ? 'success' : 'info'); load(); }).catch(function (e) { toast(e.message, 'error'); }); }; });
      }).catch(function (e) { el.querySelector('[data-b]').textContent = 'Could not load: ' + (e && e.message || e); });
    }
    load();
  }
  w.TMDevelop = { develop: develop, fuel: fuel, supplies: supplies, ladderMini: ladderMini };
})(window, document);
