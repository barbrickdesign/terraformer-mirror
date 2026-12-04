/* 💲 Dollar values for ARAYA Energy (Ryan 2026-10-14). Every Energy amount can show what it is worth in dollars at the
   withdrawal floor: Energy can be withdrawn once its market cap reaches $100k, so a balance is valued at the $100k
   market-cap price ($0.0001 per Energy at 1 billion supply) — or today's market price if that is higher.
   TMUsd.of(energy) → dollars · TMUsd.fmt(energy) → "$1.23" · TMUsd.tag(energy) → small styled span. Server: /economy/public */
(function (w, d) {
  'use strict';
  if (w.TMUsd) return;
  var floor = 100000 / 1e9, at = 0, loading = false;
  function econ() { try { var e = w.cfgGame && w.cfgGame.getState && w.cfgGame.getState().economy; if (e) return e; } catch (_) {} return null; }
  function refresh() {
    var e = econ(); if (e && (e.energyUsdFloor || e.priceUsd)) { floor = Math.max(Number(e.energyUsdFloor) || 0, Number(e.priceUsd) || 0, (Number(e.goalMcapUsd) || 100000) / 1e9); at = Date.now(); return; }
    if (loading || Date.now() - at < 5 * 60000) return; loading = true;
    var api = w.cfgGame && w.cfgGame._api; var p = api ? api.get('/economy/public') : null;
    if (p && p.then) p.then(function (j) { loading = false; if (j && j.ok) { floor = Math.max(Number(j.energyUsdFloor) || 0, Number(j.priceUsd) || 0, (Number(j.goalMcapUsd) || 100000) / 1e9); at = Date.now(); } }, function () { loading = false; });
    else loading = false;
  }
  function of(e) { refresh(); return (Number(e) || 0) * floor; }
  function fmt(e) {
    var v = of(e), a = Math.abs(v);
    return (v < 0 ? '−' : '') + '$' + (a >= 1000 ? Math.round(a).toLocaleString() : a >= 100 ? a.toFixed(0) : a >= 1 ? a.toFixed(2) : a >= 0.01 ? a.toFixed(2) : a > 0 ? a.toPrecision(2) : '0.00');
  }
  function tag(e, style) { return '<span class="tm-usd" title="Value at withdrawal: Energy unlocks for withdrawal at a $100k market cap, so it is valued at the $100k price ($' + floor.toPrecision(2) + ' per Energy) or today\'s price if higher" style="color:#8fe3a3;font-weight:700;font-size:.85em;margin-left:4px;white-space:nowrap;' + (style || '') + '">≈' + fmt(e) + '</span>'; }
  w.TMUsd = { of: of, fmt: fmt, tag: tag, price: function () { refresh(); return floor; } };
  setTimeout(refresh, 3000); setInterval(refresh, 5 * 60000);
})(window, document);
