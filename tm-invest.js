/* ─────────────────────────────────────────────────────────────────────────────
   TerraFormer plot companies — investing UI (server: game-api/invest.js)
   Every plot that takes investment is a small company: the owner holds 1,000
   founder shares, investors buy new shares with gold or Energy. This file draws the
   company card in the plot panel, the portfolio in the Investments panel, and
   the "How plot investing works" explainer — always with the real numbers.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  function g() { return w.cfgGame || null; }
  function api() { return g() && g()._api; }
  function me() { return g() && g().getPlayer && g().getPlayer(); }
  function toast(m, t) { try { g()._toast(m, t); } catch (_) { alert(m); } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n, dp) { n = Number(n) || 0; var a = Math.abs(n); if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M'; if (a >= 1e4) return (n / 1e3).toFixed(1) + 'k'; return n.toLocaleString(undefined, { maximumFractionDigits: dp == null ? 0 : dp }); }
  function px(n) { n = Number(n) || 0; return n >= 100 ? fmt(n, 0) : n >= 1 ? n.toFixed(2) : n.toFixed(4); }
  function pct(n, plus) { if (n == null || !isFinite(n)) return '—'; return (plus && n > 0 ? '+' : '') + (Math.abs(n) < 10 ? n.toFixed(1) : Math.round(n)) + '%'; }
  function col(n) { return n == null ? '#aaa' : n > 0 ? '#7cff9b' : n < 0 ? '#ff7a7a' : '#aaa'; }
  function sid(s) { return String(s || '').replace(/[^\w\-.]/g, ''); }
  var COIN = '💰', Energy = '<img src="images/brand/energy-coin-64.webp" alt="Energy" style="width:13px;height:13px;vertical-align:-2px">';
  var WORKER = {
    owner: ['⛏️', 'The owner is auto-mining it', '#7cff9b'],
    crew: ['👷', 'Investor crew is working it (owner isn\'t)', '#ffd86b'],
    idle: ['💤', 'Nobody works it yet — capital hires a crew', '#aaa'],
    exhausted: ['🪨', 'Worked out — little or no output left', '#ff9a7a'],
  };
  injectCss();

  function injectCss() {
    if (d.getElementById('tmi-css')) return;
    var s = d.createElement('style'); s.id = 'tmi-css';
    s.textContent = '.tmi{margin-top:10px;padding:10px;border-radius:10px;background:rgba(120,90,255,.07);border:1px solid rgba(160,120,255,.3);font-size:12px;color:#ddd}'
      + '.tmi h4{margin:0 0 6px;font-size:13px;color:#c9a8ff;display:flex;align-items:center;gap:6px}.tmi h4 .tmi-px{margin-left:auto;color:#ffd86b;font-size:14px}'
      + '.tmi-g{display:grid;grid-template-columns:1fr 1fr;gap:3px 12px}.tmi-r{display:flex;justify-content:space-between;gap:6px;padding:2px 0;border-bottom:1px dashed rgba(255,255,255,.05)}.tmi-r span:first-child{color:#999}.tmi-r b{color:#eee;font-weight:700;text-align:right}'
      + '.tmi-bar{height:6px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden;margin:3px 0 6px}.tmi-bar i{display:block;height:100%;background:linear-gradient(90deg,#8a5cff,#ffd86b)}'
      + '.tmi-box{margin-top:8px;padding:8px;border-radius:8px;background:rgba(0,0,0,.25);border:1px solid rgba(255,255,255,.08)}'
      + '.tmi-split{display:flex;height:16px;border-radius:5px;overflow:hidden;font-size:9px;font-weight:700;margin:4px 0}.tmi-split div{display:flex;align-items:center;justify-content:center;color:#111;white-space:nowrap;overflow:hidden}'
      + '.tmi-in{display:flex;gap:6px;margin:6px 0}.tmi-in input{flex:1;min-width:0;margin:0}.tmi-cur{display:flex;border:1px solid rgba(255,255,255,.15);border-radius:7px;overflow:hidden}.tmi-cur button{background:none;border:0;color:#aaa;padding:5px 9px;font-size:12px;cursor:pointer}.tmi-cur button.on{background:rgba(255,215,0,.15);color:#ffd86b}'
      + '.tmi-q{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0}.tmi-q button{font-size:10px;padding:3px 8px}'
      + '.tmi-quote{line-height:1.6;color:#ccc}.tmi-quote b{color:#ffd86b}.tmi-note{color:#888;font-size:10.5px;margin-top:6px;line-height:1.45}.tmi a{color:#9cc8ff;cursor:pointer}'
      + '.tmi-sell{display:flex;gap:5px;margin-top:6px}.tmi-sell button{flex:1;font-size:11px;padding:6px 4px}'
      + '.tmi-pf{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center}.tmi-pf b{display:block;font-size:15px;color:#ffd86b}.tmi-pf span{font-size:10px;color:#999}'
      + '#tmi-explain{position:fixed;inset:0;z-index:100700;background:rgba(0,0,0,.75);display:flex;align-items:flex-start;justify-content:center;padding:max(12px,env(safe-area-inset-top)) 10px 10px}'
      + '#tmi-explain>div{width:min(560px,100%);max-height:calc(var(--cfg-vh,1vh) * 100 - 24px);overflow:auto;background:#0b0f16;border:1px solid rgba(160,120,255,.4);border-radius:14px;color:#ddd;font:13px/1.55 system-ui;padding:14px 16px}'
      + '#tmi-explain h3{margin:0 0 8px;color:#c9a8ff}#tmi-explain h5{margin:12px 0 4px;color:#ffd86b;font-size:13px}#tmi-explain table{width:100%;border-collapse:collapse;font-size:12px}#tmi-explain td{padding:3px 4px;border-bottom:1px solid rgba(255,255,255,.06)}#tmi-explain td:last-child{text-align:right;color:#ffd86b}';
    (d.head || d.documentElement).appendChild(s);
  }
  function row(k, v) { return '<div class="tmi-r"><span>' + k + '</span><b>' + v + '</b></div>'; }
  function spark(hist) {
    var p = (hist || []).map(function (h) { return Number(h.px) || 0; }).filter(function (x) { return x > 0; });
    if (p.length < 2) return '';
    var lo = Math.min.apply(null, p), hi = Math.max.apply(null, p), W = 120, H = 26, rg = (hi - lo) || hi * 0.01 || 1;
    var pts = p.map(function (v, i) { return (i / (p.length - 1) * W).toFixed(1) + ',' + (H - 2 - (v - lo) / rg * (H - 4)).toFixed(1); }).join(' ');
    var up = p[p.length - 1] >= p[0];
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="display:block"><polyline points="' + pts + '" fill="none" stroke="' + (up ? '#7cff9b' : '#ff7a7a') + '" stroke-width="1.6"/></svg>';
  }
  function splitBar(c) {
    var inv = c.split ? c.split.investorsPct : 0, own = 100 - inv, ret = inv * ((c.rules && c.rules.RETAIN) || 0.2), div = inv - ret;
    return '<div class="tmi-split"><div style="width:' + own + '%;background:#ffd86b">Owner ' + Math.round(own) + '%</div>'
      + (div > 0 ? '<div style="width:' + div + '%;background:#7cff9b">Dividends ' + Math.round(div) + '%</div>' : '')
      + (ret > 0 ? '<div style="width:' + ret + '%;background:#9a7cff;color:#fff">' + (ret > 9 ? 'Kept ' : '') + Math.round(ret) + '%</div>' : '') + '</div>';
  }

  /* ── company card (plot panel) ── */
  var Q = {};   // per-plot quote state
  function card(plotId, mount, opts) {
    opts = opts || {};
    if (typeof mount === 'string') mount = d.getElementById(mount);
    if (!mount || !api()) return;
    var p = me(), pid = sid(plotId);
    mount.innerHTML = '<div class="tmi"><span class="cfg-spinner"></span> Loading the plot\'s company…</div>';
    var q = Q[pid] || (Q[pid] = { cur: 'gold', amt: '' });
    api().get('/invest/plot/' + encodeURIComponent(pid) + (p ? '?userId=' + encodeURIComponent(p.userId) + '&quote=1' : '?quote=1')).then(function (r) {
      var c = r.company; if (!c) { mount.innerHTML = ''; return; }
      var isOwn = p && c.ownerId === p.userId, wk = WORKER[c.worker] || WORKER.idle, b = Number(c.boost) || 1;
      var h = '<div class="tmi" data-tmi="' + pid + '">'
        + '<h4>🏢 ' + (c.notFormed ? 'Plot shares' : 'Plot company') + ' <span class="tmi-px">' + px(c.sharePrice) + ' ' + COIN + '<span style="font-size:10px;color:#999"> /share</span></span></h4>'
        + (c.change24hPct != null ? '<div style="display:flex;align-items:center;gap:8px;margin:-2px 0 6px"><span style="color:' + col(c.change24hPct) + ';font-weight:700">' + pct(c.change24hPct, true) + ' today</span>' + spark(c.history) + '</div>' : '');
      if (c.notFormed) {
        h += '<div style="color:#bbb;margin-bottom:6px">Nobody has invested in this plot yet. Shares start at <b style="color:#ffd86b">1 gold</b>. The owner\'s stake is the plot itself (worth ' + fmt(c.plotValue) + '); yours would be the capital you put in. Capital equal to the plot\'s value doubles what it produces.</div>';
      } else {
        var capPct = Math.min(100, (c.capital / Math.max(1, c.capitalCap)) * 100), bPct = Math.min(100, (b - 1) * 100);
        h += '<div class="tmi-g">'
          + row('Owner\'s stake (plot)', fmt(c.plotValue) + ' · ' + pct(c.ownerStakePct)) + row('Investors\' capital', fmt(c.capital) + ' · ' + pct(c.investorStakePct))
          + row('Output / day', fmt(c.outputPerDay) + ' ' + COIN) + row('Investors', String(c.investorCount))
          + row('Dividends / day', fmt(c.split.dividendsPerDay) + ' ' + COIN) + row('Dividend yield', pct(c.dividendYieldPct) + '/day')
          + row('Kept as capital', '+' + fmt(c.split.retainedPerDay) + '/day') + row('Upkeep', '−' + fmt(c.split.upkeepPerDay) + '/day')
          + '</div>'
          + (c.capitalTm ? '<div class="tmi-note" style="margin-top:2px">Capital includes ' + fmt(c.capitalTm, 2) + ' ' + Energy + '.</div>' : '')
          + '<div style="margin-top:6px;color:#999">Capital ' + fmt(c.capital) + (c.capital < c.capitalCap ? ' · full ×2 boost at ' + fmt(c.capitalCap) : ' · full ×2 boost reached (no limit on investment)') + '</div><div class="tmi-bar"><i style="width:' + capPct + '%"></i></div>'
          + '<div style="color:#999">Capital boost <b style="color:#c9a8ff">×' + b.toFixed(2) + '</b> on everything mined here' + (b < 2 && c.boostFull > 0 ? ' · ×2 at ' + fmt(c.boostFull) + ' more' : '') + '</div><div class="tmi-bar"><i style="width:' + bPct + '%"></i></div>'
          + '<div style="color:' + wk[2] + '">' + wk[0] + ' ' + wk[1] + '</div>'
          + (c.deposit ? '<div style="color:#999;margin-top:3px">🪨 Deposit ×' + c.deposit + ' · ' + (c.reservePct != null ? c.reservePct + '% of the ground left' : '') + ' — bigger, richer deposits are worth more, so they can take more capital (more shares).</div>' : '')
          + (c.fuelPaidToday ? '<div style="color:#ffb36b;margin-top:3px">⛽ The owner\'s tank ran dry — the company paid ' + fmt(c.fuelPaidToday) + ' gold of fuel today to keep it producing.</div>' : '')
          + '<div style="margin-top:6px;color:#999">Where each gold mined here goes:</div>' + splitBar(c)
          + '<div class="tmi-note">Owner: <b style="color:#ffd86b">' + fmt(c.split.ownerPerDay) + '/day</b> (it would be ' + fmt(c.split.ownerWithoutInvestors) + '/day with no investors).</div>';
      }
      if (c.mine) {
        var m = c.mine;
        h += '<div class="tmi-box"><b style="color:#7cff9b">📈 Your stake</b>'
          + '<div class="tmi-g" style="margin-top:4px">' + row('Shares', fmt(m.shares, 2) + ' (' + pct(m.pctOfInvestors) + ' of capital)') + row('You put in', fmt(m.cost) + (m.costTm ? ' <span style="color:#999;font-weight:400">(' + fmt(m.costTm, 2) + ' Energy)</span>' : ''))
          + row('Value now', fmt(m.value) + ' ' + COIN) + row('Dividends earned', fmt(m.earned) + ' ' + COIN)
          + row('Est. dividends', '≈' + fmt(m.estDailyDividend, 1) + '/day') + row('Total return', '<span style="color:' + col(m.totalReturnPct) + '">' + pct(m.totalReturnPct, true) + '</span>')
          + '</div>'
          + '<div class="tmi-note">' + (m.isLocked ? '🔒 Locked ' + Math.ceil(m.lockMsLeft / 864e5) + ' more day(s) — selling now costs 10% of your profit only (' + fmt(m.earlyFeeNow || 0) + ' gold now); what you put in always comes back in full.' : '🔓 Unlocked — sell any time, no fee.') + ' Selling everything now pays ' + fmt(m.cashOutNow) + ' gold.</div>'
          + '<div class="tmi-sell"><button class="cfg-btn" data-sell="0.25">Sell 25%</button><button class="cfg-btn" data-sell="0.5">Sell 50%</button><button class="cfg-btn danger" data-sell="1">Sell all</button></div></div>';
      }
      var canBuy = p && !isOwn && !opts.listed && !opts.noBuy;
      if (canBuy) {
        h += '<div class="tmi-box"><b style="color:#ffd86b">' + (c.mine ? '➕ Buy more shares' : '📈 Buy shares in this plot') + '</b>'
          + '<div class="tmi-in"><div class="tmi-cur"><button data-cur="gold" class="' + (q.cur === 'gold' ? 'on' : '') + '">💰 Gold</button><button data-cur="tm" class="' + (q.cur === 'tm' ? 'on' : '') + '">' + Energy + ' Energy</button></div>'
          + '<input class="cfg-input" type="number" min="1" step="1" data-amt placeholder="' + (q.cur === 'tm' ? 'Energy to invest' : 'Gold to invest (min 100)') + '" value="' + esc(q.amt) + '"></div>'
          + '<div class="tmi-q">' + (q.cur === 'tm' ? [10, 50, 100, 500] : [100, 1000, 5000, 10000]).map(function (v) { return '<button class="cfg-btn" data-q="' + v + '">' + fmt(v) + '</button>'; }).join('') + '<button class="cfg-btn" data-q="max">Max</button></div>'
          + '<div class="tmi-quote" data-quote>' + (q.amt ? 'Working it out…' : 'Enter an amount to see exactly what you get.') + '</div>'
          + '<button class="cfg-btn purple" data-buy style="width:100%;margin-top:6px;padding:9px">📈 Buy shares</button>'
          + '<div class="tmi-note">1 Energy ≈ ' + fmt(c.tmRate, 2) + ' gold here. Energy you invest comes back as Energy when you sell.</div></div>';
      } else if (isOwn) {
        h += c.capital > 0
          ? '<div class="tmi-note">👑 Your stake is the plot itself. Investors\' ' + fmt(c.capital) + ' of capital makes it produce ×' + b.toFixed(2) + ', and you keep ' + (c.split ? Math.round(100 - c.split.investorsPct) : 100) + '% of everything it mines, so you end up ahead of where you\'d be without them. If you sell the plot, the investors\' shares go with it.</div>'
          : '<div class="tmi-note">👑 Your stake is the plot itself. No investors yet, so it produces at ×1 and you keep 100%. When other players buy shares, their capital boosts output: capital equal to the plot\'s value (' + fmt(c.plotValue) + ') doubles it to ×2. You keep the larger part and end up ahead.</div>';
      } else if (opts.listed) {
        h += '<div class="tmi-note">🟣 Listed for sale — new shares open again once it is sold or unlisted. Existing investors keep their shares when it sells.</div>';
      }
      if (c.holders && c.holders.length) {
        h += '<details style="margin-top:6px"><summary style="cursor:pointer;color:#9cc8ff">👥 Who owns this plot (' + (c.holders.length + 1) + ')</summary>'
          + '<div class="tmi-r"><span>👑 ' + esc(c.ownerName) + ' — the plot</span><b>' + fmt(c.plotValue) + ' · ' + pct(c.ownerStakePct) + '</b></div>'
          + c.holders.map(function (x) { return '<div class="tmi-r"><span>' + esc(x.name) + ' — ' + fmt(x.shares, 1) + ' shares</span><b>' + fmt(x.value) + ' · ' + pct(x.pct * c.investorStakePct / 100) + '</b></div>'; }).join('') + '</details>';
      }
      h += '<div style="margin-top:6px"><a data-explain>ℹ️ How plot investing works</a></div></div>';
      mount.innerHTML = h;
      wire(mount, pid, c, opts);
      if (canBuy && q.amt) requote(mount, pid);
    }).catch(function (e) { mount.innerHTML = '<div class="tmi" style="color:#ff9a7a">Could not load this plot\'s company: ' + esc(e && e.message || e) + '</div>'; });
  }
  function wire(mount, pid, c, opts) {
    var q = Q[pid], t = null;
    mount.querySelectorAll('[data-cur]').forEach(function (b) { b.onclick = function () { q.cur = b.dataset.cur; q.amt = ''; card(pid, mount, opts); }; });
    var inp = mount.querySelector('[data-amt]');
    if (inp) inp.oninput = function () { q.amt = inp.value; clearTimeout(t); t = setTimeout(function () { requote(mount, pid); }, 350); };
    mount.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () {
      var v = b.dataset.q;
      if (v === 'max') { var p = me() || {}; v = q.cur === 'tm' ? Math.floor(Number(p.arayaEnergyBalance) || 0) : Math.floor(Number(p.gold) || 0); }
      q.amt = String(v); if (inp) inp.value = q.amt; requote(mount, pid);
    }; });
    var bb = mount.querySelector('[data-buy]'); if (bb) bb.onclick = function () { buy(pid, mount, opts); };
    mount.querySelectorAll('[data-sell]').forEach(function (b) { b.onclick = function () { sell(pid, Number(b.dataset.sell), c, function () { card(pid, mount, opts); }); }; });
    var ex = mount.querySelector('[data-explain]'); if (ex) ex.onclick = function () { explain(c); };
  }
  function requote(mount, pid) {
    var q = Q[pid], box = mount.querySelector('[data-quote]'), p = me(); if (!box) return;
    var a = Math.floor(Number(q.amt) || 0); if (a <= 0) { box.textContent = 'Enter an amount to see exactly what you get.'; return; }
    api().get('/invest/plot/' + encodeURIComponent(pid) + '?' + (p ? 'userId=' + encodeURIComponent(p.userId) + '&' : '') + (q.cur === 'tm' ? 'tm=' : 'gold=') + a).then(function (r) {
      var x = r.quote; if (!x) return;
      box.innerHTML = (x.pastFullBoost ? '<div style="color:#ffd86b">ℹ️ This takes the plot past its full ×2 boost. There\'s no limit on investing, but capital beyond the plot\'s value doesn\'t add output, so it spreads the same dividends over more shares.</div>' : '')
        + 'You get <b>' + fmt(x.shares, 2) + ' shares</b> at ' + px(x.sharePrice) + ' gold · investors would own ' + pct(x.investorStakePctAfter) + ' of the plot'
        + '<br>Capital boost after: <b>×' + Number(x.boostAfter).toFixed(2) + '</b> → output ≈ <b>' + fmt(x.outputPerDayAfter) + '</b> gold/day'
        + '<br>Your dividends ≈ <b>' + fmt(x.yourDividendPerDay, 1) + '</b> gold/day (' + pct(x.yourYieldPct) + '/day)' + (x.paybackDays ? ' · paid back in ≈ <b>' + fmt(x.paybackDays) + '</b> days' : '')
        + '<br><span style="color:#999">Owner then makes ≈ ' + fmt(x.ownerPerDayAfter) + '/day (vs ' + fmt(x.ownerWithoutInvestors) + ' with no investors) · 7-day lock</span>';
    }).catch(function () {});
  }
  function buy(pid, mount, opts) {
    var p = me(), q = Q[pid]; if (!p) { toast('Sign in to invest.', 'error'); return; }
    var a = Number(q.amt) || 0; if (a <= 0) { toast('Enter an amount first.', 'error'); return; }
    var body = { userId: p.userId, plotId: pid }; if (q.cur === 'tm') body.tmAmount = a; else body.goldAmount = Math.floor(a);
    var bb = mount.querySelector('[data-buy]'); if (bb) { bb.disabled = true; bb.textContent = 'Buying…'; }
    api().post('/invest', body).then(function (r) {
      if (r.goldBalance != null) p.gold = r.goldBalance; if (r.arayaEnergyBalance != null) p.arayaEnergyBalance = r.arayaEnergyBalance;
      toast('📈 ' + r.message + '. Locked for 7 days.', 'success');
      q.amt = ''; changed(pid, true); card(pid, mount, opts);
    }).catch(function (e) { toast(e.message || 'Investment failed', 'error'); if (bb) { bb.disabled = false; bb.textContent = '📈 Buy shares'; } });
  }
  function sell(pid, frac, c, done) {
    var p = me(); if (!p || !c || !c.mine) return;
    var m = c.mine, n = frac >= 1 ? null : m.shares * frac, est = Math.round(m.cashOutNow * (frac >= 1 ? 1 : frac));
    if (!confirm('Sell ' + (frac >= 1 ? 'all your' : Math.round(frac * 100) + '% of your') + ' shares for about ' + est.toLocaleString() + ' gold' + (m.costTm ? ' (part in Energy)' : '') + '?' + (m.isLocked ? '\n\nStill locked: the 10% early-exit fee only applies to your profit' + (m.earlyFeeNow ? ' (about ' + Math.round(m.earlyFeeNow * (frac >= 1 ? 1 : frac)).toLocaleString() + ' gold)' : ' — you have no profit yet, so no fee') + '. What you put in comes back in full.' : ''))) return;
    api().post('/invest/sell', frac >= 1 ? { userId: p.userId, plotId: pid, all: true } : { userId: p.userId, plotId: pid, shares: n }).then(function (r) {
      if (r.goldBalance != null) p.gold = r.goldBalance; if (r.arayaEnergyBalance != null) p.arayaEnergyBalance = r.arayaEnergyBalance;
      toast('💸 ' + r.message, 'success'); changed(pid, r.remainingShares > 0); if (done) done();
    }).catch(function (e) { toast(e.message || 'Sale failed', 'error'); });
  }
  function changed(pid, holding) { try { g()._investChanged(pid, holding); } catch (_) {} try { g()._syncPlayer(); } catch (_) {} }

  /* ── portfolio (Investments panel) ── */
  function portfolio(body) {
    var p = me(); if (!body) return;
    if (!p) { body.innerHTML = '<div style="color:#888;text-align:center;padding:20px">Sign in to see your investments.</div>'; return; }
    body.innerHTML = '<div style="color:#888;text-align:center;padding:20px"><span class="cfg-spinner"></span> Loading your shares…</div>';
    api().get('/invest/my-investments?userId=' + encodeURIComponent(p.userId)).then(function (r) {
      var L = r.investments || [], T = r.totals || {};
      var h = '<button class="cfg-btn" style="font-size:11px;padding:5px 10px;margin-bottom:10px" onclick="window.cfgGame._showPanel(\'mine\')">&larr; Mine</button>'
        + '<div class="tmi" style="margin-top:0"><h4>📊 Your plot shares</h4>'
        + '<div class="tmi-pf"><div><b>' + T.positions + '</b><span>Plots</span></div><div><b>' + fmt(T.cost) + '</b><span>Put in</span></div><div><b>' + fmt(T.value) + '</b><span>Value now</span></div>'
        + '<div><b style="color:#7cff9b">' + fmt(T.earned) + '</b><span>Dividends earned</span></div><div><b>≈' + fmt(T.estDaily) + '</b><span>Dividends / day</span></div><div><b style="color:' + col(T.totalReturnPct) + '">' + pct(T.totalReturnPct, true) + '</b><span>Total return</span></div></div>'
        + (r.payout && L.length ? '<div style="margin:8px 0 2px;padding:8px 10px;border-radius:9px;background:rgba(124,255,155,.06);border:1px solid rgba(124,255,155,.3);display:flex;align-items:center;gap:10px;flex-wrap:wrap">'
          + '<span style="font-size:20px">⏱️</span><div style="flex:1;min-width:160px"><div style="font-size:12px;color:#aaa">Next dividend payout in</div><b id="tmi-next-t" data-at="' + esc(r.payout.nextAt) + '" data-skew="' + (Date.parse(r.payout.now) - Date.now()) + '" style="font:800 18px ui-monospace,Consolas,monospace;color:#7cff9b">--:--</b></div>'
          + '<div style="text-align:right"><div style="font-size:12px;color:#aaa">about</div><b style="font-size:16px;color:#ffd86b">' + (r.payout.capReached ? '0' : '+' + fmt(r.payout.estNext, 1)) + ' 💰</b></div>'
          + '<div style="flex-basis:100%;font-size:11px;color:#999">' + (r.payout.capReached ? 'You reached today\'s ' + fmt(T.dailyCap) + '-gold dividend limit; payouts resume at midnight UTC.' : 'Dividends are paid every ' + r.payout.cycleMinutes + ' minutes while the plots you hold shares in are mining (≈' + fmt(T.estDaily) + ' gold/day). Amounts vary with each plot\'s output.') + '</div></div>' : '')
        + '<div class="tmi-note">Today: ' + fmt(T.dividendsToday) + ' of your ' + fmt(T.dailyCap) + ' daily dividend limit. <a data-explain>ℹ️ How plot investing works</a></div></div>'
        + '<div class="cfg-auto-card" style="margin:10px 0;padding:10px;border-color:rgba(124,255,155,0.35);"><div style="color:#7cff9b;font-weight:700;margin-bottom:6px;">🔎 Find plots to invest in</div>'
        + '<div style="display:flex;gap:5px;margin-bottom:6px;"><input id="cfg-inv-q" class="cfg-input" style="margin:0;flex:1;padding:6px 8px;font-size:12px;" placeholder="Player name, plot id or region" onkeydown="if(event.key===\'Enter\')window.cfgGame._investDiscover()"/>'
        + '<select id="cfg-inv-sort" class="cfg-input" style="margin:0;width:auto;padding:5px;font-size:12px;" onchange="window.cfgGame._investDiscover()"><option value="value">Value ↓</option><option value="players">Real players</option><option value="newest">Newest</option><option value="score">Score ↓</option><option value="invested">Most invested</option></select>'
        + '<button class="cfg-btn green" style="padding:6px 10px;" onclick="window.cfgGame._investDiscover()">Search</button></div><div id="cfg-inv-discover" style="font-size:12px;color:#888;">Search a player\'s name to see every plot they own.</div></div>';
      if (!L.length) h += '<div style="color:#888;text-align:center;padding:16px">You don\'t hold shares in any plot yet. Open someone\'s plot on the map and use <b>Buy shares</b>.</div>';
      else {
        h += '<div class="cfg-section-label">📈 Your positions (' + L.length + ')</div>'
          + '<div style="display:flex;gap:5px;margin-bottom:8px"><select class="cfg-input" data-sort style="margin:0;padding:5px;font-size:12px"><option value="value">Value ↓</option><option value="daily">Dividends/day ↓</option><option value="earned">Earned ↓</option><option value="ret">Return ↓</option><option value="idle">Not working first</option></select></div><div data-list></div>';
      }
      body.innerHTML = h;
      (function () { var tEl = body.querySelector('#tmi-next-t'); if (!tEl) return; clearInterval(body._tmiT); var at = Date.parse(tEl.getAttribute('data-at')) || 0, skew = Number(tEl.getAttribute('data-skew')) || 0;
        var tick = function () { if (!document.body.contains(tEl)) { clearInterval(body._tmiT); return; } var ms = at - (Date.now() + skew); if (ms <= 0) { tEl.textContent = 'paying now…'; at += 30 * 60000; return; } var s2 = Math.floor(ms / 1000), mm = Math.floor(s2 / 60), ss = s2 % 60; tEl.textContent = mm + ':' + (ss < 10 ? '0' : '') + ss; };
        tick(); body._tmiT = setInterval(tick, 1000); })();
      var ex = body.querySelector('[data-explain]'); if (ex) ex.onclick = function () { explain(L[0] && L[0].company); };
      var list = body.querySelector('[data-list]');
      function draw(so) {
        var S = { value: function (a, b) { return b.company.mine.value - a.company.mine.value; }, daily: function (a, b) { return b.company.mine.estDailyDividend - a.company.mine.estDailyDividend; },
          earned: function (a, b) { return b.company.mine.earned - a.company.mine.earned; }, ret: function (a, b) { return b.company.mine.totalReturnPct - a.company.mine.totalReturnPct; },
          idle: function (a, b) { var o = { idle: 0, exhausted: 1, crew: 2, owner: 3 }; return (o[a.company.worker] || 0) - (o[b.company.worker] || 0); } };
        list.innerHTML = L.slice().sort(S[so] || S.value).map(function (x) {
          var c = x.company, m = c.mine, wk = WORKER[c.worker] || WORKER.idle, pid = sid(x.plotId);
          return '<div class="tmi" style="margin-top:8px"><h4>📍 ' + esc(x.regionName || x.region || pid) + ' <span style="color:#999;font-weight:400;font-size:11px">· ' + esc(c.ownerName) + '</span><span class="tmi-px">' + px(c.sharePrice) + (c.change24hPct != null ? ' <span style="font-size:10px;color:' + col(c.change24hPct) + '">' + pct(c.change24hPct, true) + '</span>' : '') + '</span></h4>'
            + '<div style="color:' + wk[2] + ';margin-bottom:4px">' + wk[0] + ' ' + wk[1] + ' · boost ×' + Number(c.boost).toFixed(2) + ' · ' + fmt(c.outputPerDay) + ' gold/day</div>'
            + '<div class="tmi-g">' + row('Put in', fmt(m.cost)) + row('Value now', fmt(m.value)) + row('Dividends earned', fmt(m.earned)) + row('Est. dividends', '≈' + fmt(m.estDailyDividend, 1) + '/day')
            + row('Shares', fmt(m.shares, 1) + ' · ' + pct(m.pctOfInvestors)) + row('Total return', '<span style="color:' + col(m.totalReturnPct) + '">' + pct(m.totalReturnPct, true) + '</span>') + '</div>'
            + '<div class="tmi-note">' + (m.isLocked ? '🔒 ' + Math.ceil(m.lockMsLeft / 864e5) + 'd left of the 7-day lock' : '🔓 Unlocked') + (m.lastDividendAt ? ' · last dividend ' + ago(m.lastDividendAt) : ' · no dividend yet') + '</div>'
            + '<div class="tmi-sell"><button class="cfg-btn" data-open="' + pid + '">📍 Open plot</button><button class="cfg-btn" data-ps="' + pid + '" data-f="0.5">Sell 50%</button><button class="cfg-btn danger" data-ps="' + pid + '" data-f="1">Sell all</button></div></div>';
        }).join('');
        list.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { try { g()._openPlotById(b.dataset.open); } catch (_) {} }; });
        list.querySelectorAll('[data-ps]').forEach(function (b) { b.onclick = function () { var x = L.find(function (y) { return sid(y.plotId) === b.dataset.ps; }); if (x) sell(b.dataset.ps, Number(b.dataset.f), x.company, function () { portfolio(body); }); }; });
      }
      if (list) { draw('value'); var so = body.querySelector('[data-sort]'); if (so) so.onchange = function () { draw(so.value); }; }
    }).catch(function (e) { body.innerHTML = '<div style="color:#ff6060;text-align:center;padding:20px">Could not load investments: ' + esc(e && e.message || e) + '</div>'; });
  }
  function ago(ts) { var s = (Date.now() - new Date(ts).getTime()) / 1000; if (s < 3600) return Math.max(1, Math.floor(s / 60)) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return Math.floor(s / 86400) + 'd ago'; }

  /* ── explainer ── */
  function explain(c) {
    var R = (c && c.rules) || { MIN_GOLD: 100, OPERATOR_FEE: 0.15, RETAIN: 0.25, MAX_INVESTOR_PART: 0.45, MAX_BOOST: 2, CAPITAL_CAP: 1, INVESTOR_DAILY_CAP: 0.02, BOOST_DAILY_CAP: 0.025, PLAYER_DIV_CAP: 25000, UPKEEP: 0.0025, LOCK_DAYS: 7, EARLY_FEE: 0.1, CREW_EFFICIENCY: 0.75 };
    // worked example: a plot worth 10,000 producing 200 gold/day before investment; you put in 5,000
    var V = 10000, Y0 = 200, I = 5000, f = I / (I + V), b = 1 + Math.min(R.MAX_BOOST - 1, I / V), Y = Y0 * b;
    var inv = Math.min(R.MAX_INVESTOR_PART * Y, Y * f * (1 - R.OPERATOR_FEE), R.INVESTOR_DAILY_CAP * I + 20), div = inv * (1 - R.RETAIN), ret = inv * R.RETAIN, own = Y - inv, up = I * R.UPKEEP;
    var old = d.getElementById('tmi-explain'); if (old) old.remove();
    var el = d.createElement('div'); el.id = 'tmi-explain';
    el.innerHTML = '<div><div style="display:flex;align-items:center"><h3 style="flex:1">🏢 How plot investing works</h3><button class="cfg-close-btn" data-x>✕</button></div>'
      + '<p>Every plot that takes investment becomes a small <b>company</b>. The owner\'s stake is <b>the plot itself</b>. The investors\' stake is the <b>capital</b> they put in, gold or Energy, which the company holds and works with. You\'re not lending to the owner. You own part of what the plot produces.</p>'
      + '<h5>1 · Shares and the share price</h5><p>Shares start at <b>1 gold</b>. After that, <b>share price = capital ÷ shares</b>. You pay exactly what a share is worth and get exactly that back when you sell. Buying in never dilutes anyone, and selling can\'t leave the others short.</p>'
      + '<p>The price moves every day. <b>Up</b> when the plot earns, because ' + Math.round(R.RETAIN * 100) + '% of the investors\' earnings stay in as capital. <b>Down</b> through equipment upkeep: ' + (R.UPKEEP * 100).toFixed(2) + '% of capital a day, which is burned and leaves the game. A plot that\'s worked well climbs. An idle or worked-out plot slides.</p>'
      + '<h5>2 · What your money does for the plot</h5><p>Capital boosts everything mined on the plot: capital equal to the plot\'s value <b>doubles its output</b> (×1 → ×' + R.MAX_BOOST + '). That covers digging, panning and auto-mining. There\'s no limit on how much a plot can take. Past the full ×' + R.MAX_BOOST + ' boost, extra capital adds no output, so dividends per share get thinner. The best returns are on rich plots that aren\'t fully funded yet.</p>'
      + '<h5>3 · Who does the work</h5><p>If the owner auto-mines the plot, their gear does the work. If they don\'t (an NPC, or a player who\'s away), the capital hires an <b>investor crew</b>. The crew works it around the clock at ' + Math.round(R.CREW_EFFICIENCY * 100) + '% of a starter auto-miner, after fuel, and uses up the mineral reserve like any mining. Money in an inactive plot still earns.</p>'
      + '<h5>4 · How each gold mined is split</h5><p>The investors\' part is <b>capital ÷ (capital + plot value)</b> of the output, less a ' + Math.round(R.OPERATOR_FEE * 100) + '% operator fee for the owner, and never more than ' + Math.round(R.MAX_INVESTOR_PART * 100) + '%. Of that part, ' + Math.round((1 - R.RETAIN) * 100) + '% is paid to investors right away as <b>dividends</b> and ' + Math.round(R.RETAIN * 100) + '% stays in as capital. The owner keeps the rest. Because the boost grows the plot\'s output by more than investors take, <b>the owner ends up ahead</b>.</p>'
      + '<h5>Worked example</h5><table>'
      + '<tr><td>Plot value · output before investment</td><td>' + fmt(V) + ' · ' + Y0 + '/day</td></tr>'
      + '<tr><td>You invest ' + fmt(I) + ' at 1 gold a share</td><td>' + fmt(I) + ' shares</td></tr>'
      + '<tr><td>Investors\' stake = 5,000 ÷ 15,000</td><td>' + pct(f * 100) + '</td></tr>'
      + '<tr><td>Capital boost</td><td>×' + b.toFixed(2) + ' → ' + fmt(Y) + '/day</td></tr>'
      + '<tr><td>Your dividends</td><td>' + fmt(div, 1) + '/day (' + pct(div / I * 100) + ')</td></tr>'
      + '<tr><td>Kept as capital − upkeep</td><td>' + fmt(ret, 1) + ' − ' + fmt(up, 1) + ' = ' + (ret - up >= 0 ? '+' : '') + fmt(ret - up, 1) + '/day</td></tr>'
      + '<tr><td>Owner gets</td><td>' + fmt(own) + '/day (was ' + Y0 + ')</td></tr></table>'
      + '<p class="tmi-note">This assumes the plot is worked all day. Real numbers depend on the plot\'s score, tier, water and reserve left, and on how hard the owner works it. Each plot\'s card shows its real output.</p>'
      + '<h5>5 · Selling</h5><p>Sell any amount whenever you like: shares × today\'s price, paid back in the same gold/Energy mix you invested. A ' + Math.round(R.EARLY_FEE * 100) + '% fee applies inside the ' + R.LOCK_DAYS + '-day lock, and the fee stays in the company for the other investors.</p>'
      + '<h5>6 · When the plot changes hands</h5><p><b>Sold</b> to a player or the System Reserve: your shares carry over and keep earning. <b>Cashed in or abandoned</b>: the company closes and its capital is paid back to investors in proportion to their shares.</p>'
      + '<h5>7 · Safety limits</h5><p>The boost can add at most ' + (R.BOOST_DAILY_CAP * 100).toFixed(1) + '% of a plot\'s capital in gold per day; after that it pauses until tomorrow. Investors take at most ' + (R.INVESTOR_DAILY_CAP * 100) + '% of capital + 20 per plot per day, and the rest stays with the owner. Each player can receive up to ' + fmt(R.PLAYER_DIV_CAP) + ' gold of dividends a day; anything over stays in as capital. Every gold paid out comes from real mining on that plot. Buying and selling shares never creates gold.</p></div>';
    d.body.appendChild(el);
    el.onclick = function (e) { if (e.target === el || e.target.hasAttribute('data-x')) el.remove(); };
  }

  w.TMInvest = { card: card, portfolio: portfolio, explain: explain };
})(window, document);
