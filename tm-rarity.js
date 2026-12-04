/* 💎 tm-rarity.js — how rare a stone really is, shown the same way everywhere (Ryan 2026-10-21)
   The server works it out (game-api rarity.js): species supply · origin & mine status (mined out, closed, declining…)
   · size · quality · one-of-a-kind · how many exist in the game. This draws it.
     TMRarity.chip(R)  → a small coloured tier badge ("Very rare · 1 in 6,519")
     TMRarity.panel(R) → the full "Why it's rare" breakdown */
(function (w) {
  'use strict';
  if (w.TMRarity) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var COL = { common: '#9aa4ae', uncommon: '#7cc7ff', rare: '#7cff9b', very_rare: '#ffd86b', exceptional: '#ff9f43', museum: '#ff6bd5', unique: '#e8c8ff' };
  var ICON = { species: '🌍', origin: '📍', locality: '⛏️', size: '📏', quality: '✨', unique: '🔹', census: '🎮' };
  function chip(R) { if (!R || !R.tier) return ''; var c = COL[R.tier.id] || '#ccc';
    return '<span class="tmr-chip" title="True rarity — tap the specimen for why" style="display:inline-block;padding:2px 8px;border-radius:999px;border:1px solid ' + c + ';color:' + c + ';background:rgba(0,0,0,.35);font-size:11px;font-weight:800;white-space:nowrap">💎 ' + esc(R.tier.label) + (R.tier.id === 'unique' ? '' : ' · ' + esc(R.oneInText)) + (R.status && /Mined out|closed/i.test(R.status.label) ? ' · ' + esc(R.status.label) : '') + '</span>'; }
  function panel(R) { if (!R || !R.tier) return ''; var c = COL[R.tier.id] || '#ccc';
    return '<div class="tmr-panel" style="margin-top:10px;border:1px solid ' + c + ';border-radius:12px;padding:10px 12px;background:rgba(0,0,0,.28);font-size:12.5px;line-height:1.5">'
      + '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b style="color:' + c + ';font-size:15px">💎 ' + esc(R.tier.label) + '</b><b style="color:' + c + '">' + esc(R.oneInText) + '</b></div>'
      + (R.status ? '<div style="margin-top:2px;color:#ddd">⛏️ Source: <b>' + esc(R.status.label) + '</b>' + (R.status.note ? ' — ' + esc(R.status.note) : '') + '</div>' : '')
      + '<div style="margin-top:6px;color:#bbb;font-size:11.5px">Why it\'s rare:</div>'
      + (R.reasons || []).map(function (x) { return '<div style="margin-top:3px"><b>' + (ICON[x.k] || '•') + ' ' + esc(x.label) + '</b>' + (x.f && x.f > 1 ? ' <span style="color:' + c + '">×' + (x.f >= 100 ? Math.round(x.f).toLocaleString() : x.f) + '</span>' : '') + '<br><span style="color:#cfcfcf">' + esc(x.text) + '</span></div>'; }).join('')
      + '<div style="margin-top:6px;color:#888;font-size:10.5px">Rarity combines species supply, origin, mine status, size and quality. Size odds come from a model; mine histories are factual.</div></div>'; }
  w.TMRarity = { chip: chip, panel: panel, COL: COL };
})(window);
