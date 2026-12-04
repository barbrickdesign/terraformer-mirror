/* (2026-10-27) "Contract Quests" are now just "Quests" — this shim loads tm-quests.js for anything still asking for the old file. */
(function (w, d) {
  if (w.TMQuests) { w.TMContracts = w.TMQuests; return; }
  var pend = [], sc = d.createElement('script'); sc.src = './tm-quests.js?v=' + (w.CFG_BUILD || Date.now());
  sc.onload = function () { w.TMContracts = w.TMQuests; pend.forEach(function (f) { f(); }); };
  d.head.appendChild(sc);
  w.TMContracts = { open: function () { if (w.TMQuests) w.TMQuests.open(); else pend.push(function () { w.TMQuests.open(); }); }, close: function () { if (w.TMQuests) w.TMQuests.close(); } };
})(window, document);
