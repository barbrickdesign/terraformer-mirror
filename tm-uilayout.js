/* 🧩 Page layout overrides (Ryan 2026-10-14): applies the layout changes made in Admin → Page editor on top of this page —
   hide / move / restyle / retext elements, added buttons, click actions and small scripts — per screen size
   (phone ≤600px, tablet 601–1024px, desktop ≥1025px). The page's own files are not changed.
   Safety switch: open any page with ?noui=1 to turn all layout changes off for this tab (?noui=0 turns them back on).
   Server: game-api uilayout.js */
(function (w, d) {
  'use strict';
  if (w.TMUILayout) return;
  var path = (location.pathname.split('/').pop() || 'index.html').replace(/\.html?$/, '');
  var PAGE = (path === '' || path === 'index') ? 'game' : path;
  var EDIT = /[?&]uiedit=1/.test(location.search) && w.parent !== w;
  var OFF = false;
  try { if (/[?&]noui=1/.test(location.search)) sessionStorage.setItem('tm-noui', '1'); if (/[?&]noui=0/.test(location.search)) sessionStorage.removeItem('tm-noui'); OFF = sessionStorage.getItem('tm-noui') === '1' && !EDIT; } catch (_) {}
  // In the editor preview, remember which code is attached to each element so the editor can show it.
  if (EDIT) {
    var _ael = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (t, fn, o) { try { if (fn && this && this.nodeType === 1 && !(fn && fn.__tmui)) { (this.__tmL || (this.__tmL = [])).push({ t: t, fn: fn }); } } catch (_) {} return _ael.call(this, t, fn, o); };
  }
  var MQ = { mobile: '(max-width:600px)', tablet: '(min-width:601px) and (max-width:1024px)', desktop: '(min-width:1025px)' };
  function bpOn(bp) { return !bp || bp === 'all' || w.matchMedia(MQ[bp]).matches; }
  var L = { rules: [], scripts: [] }, ran = {};
  var cfg = w.RUNTIME_CONFIG || {}, GA = (cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api';
  function selOf(r) { return r.add ? '[data-tmui-add="' + r.id + '"]' : r.sel; }
  function cssText() {
    var out = '';
    L.rules.forEach(function (r) {
      var s = selOf(r), dec = '';
      if (!s) return;
      if (r.hide) dec += 'display:none!important;';
      if (r.css) Object.keys(r.css).forEach(function (k) { if (r.css[k] !== '' && r.css[k] != null) dec += k + ':' + r.css[k] + '!important;'; });
      if (r.dx || r.dy) dec += 'translate:' + (r.dx || 0) + 'px ' + (r.dy || 0) + 'px!important;';
      if (r.rawCss) dec += r.rawCss.replace(/;?\s*$/, ';');
      if (!dec) return;
      var block = s + '{' + dec + '}';
      out += (r.bp && r.bp !== 'all') ? '@media ' + MQ[r.bp] + '{' + block + '}' : block;
    });
    if (EDIT) out += '.tmui-sel{outline:2px solid #ffd86b!important;outline-offset:1px;}';
    return out;
  }
  function q(sel) { try { return sel ? d.querySelectorAll(sel) : []; } catch (_) { return []; } }
  function place(el, ref, where) { if (where === 'before') ref.parentNode.insertBefore(el, ref); else if (where === 'after') ref.parentNode.insertBefore(el, ref.nextSibling); else if (where === 'prepend') ref.insertBefore(el, ref.firstChild); else ref.appendChild(el); }
  function setText(el, t) {
    var kids = el.children.length;
    if (!kids) { if (el.textContent !== t) el.textContent = t; return; }
    for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) { if (n.nodeValue !== t) n.nodeValue = t; return; }
    el.insertBefore(d.createTextNode(t), el.firstChild);
  }
  function getText(el) { if (!el.children.length) return el.textContent; for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) return n.nodeValue; return ''; }
  function game() { return w.cfgGame || null; }
  function runAction(a, el, e) {
    try {
      if (a.type === 'panel') { var g = game(); if (g && g._showPanel) g._showPanel(a.value); }
      else if (a.type === 'click') { var t = d.querySelector(a.value); if (t) t.click(); }
      else if (a.type === 'url') { if (/^(https?:|\.\/|\/|#)/.test(a.value)) { if (/^https?:/.test(a.value)) w.open(a.value, '_blank', 'noopener'); else location.href = a.value; } }
      else if (a.type === 'js') { (new Function('game', 'el', 'event', a.value))(game(), el, e); }
    } catch (err) { console.warn('[page editor] action failed:', err); }
  }
  var busy = false;
  function dom() {
    if (busy) return; busy = true;
    try {
      L.rules.forEach(function (r) {
        var on = bpOn(r.bp);
        if (r.add) {
          var ex = d.querySelector('[data-tmui-add="' + r.id + '"]');
          if (!on) { if (ex) ex.remove(); }
          else if (!ex) { var ref = q(r.add.ref)[0]; if (ref && ref.parentNode) { var n = d.createElement(r.add.tag || 'button'); n.setAttribute('data-tmui-add', r.id); n.textContent = r.add.text || ''; if (r.add.cls) n.className = r.add.cls; if (r.add.tag === 'a') n.href = 'javascript:void 0'; place(n, ref, r.add.where); } }
        }
        var els = q(selOf(r));
        for (var i = 0; i < els.length; i++) {
          var el = els[i], k = '__tmui_' + r.id;
          if (r.text != null) { if (on) { if (!(k + 't' in el)) el[k + 't'] = getText(el); setText(el, r.text); } else if (k + 't' in el) { setText(el, el[k + 't']); delete el[k + 't']; } }
          if (r.title != null) { if (on) { if (!(k + 'h' in el)) el[k + 'h'] = el.getAttribute('title'); el.setAttribute('title', r.title); } else if (k + 'h' in el) { if (el[k + 'h'] == null) el.removeAttribute('title'); else el.setAttribute('title', el[k + 'h']); delete el[k + 'h']; } }
          if (r.move && i === 0) {
            var ph = el[k + 'm'];
            if (on) { var rf = q(r.move.ref)[0]; if (rf && rf !== el && !el.contains(rf)) { var already = r.move.where === 'before' ? el.nextSibling === rf : r.move.where === 'after' ? rf.nextSibling === el : r.move.where === 'append' ? el.parentNode === rf && !el.nextElementSibling : el.parentNode === rf && !el.previousElementSibling;
              if (!already) { if (!ph) { ph = d.createComment('tmui ' + r.id); el.parentNode.insertBefore(ph, el); el[k + 'm'] = ph; } place(el, rf, r.move.where); } } }
            else if (ph && ph.parentNode) { ph.parentNode.insertBefore(el, ph); ph.remove(); delete el[k + 'm']; }
          }
          if (r.action && r.action.type && r.action.type !== 'none' && !el[k + 'a']) {
            el[k + 'a'] = 1;
            (function (rule, node) { var h = function (e) { var cur = L.rules.find(function (x) { return x.id === rule.id; }); if (!cur || !cur.action || cur.action.type === 'none' || !bpOn(cur.bp) || w.TMUILayout.picking) return; if (cur.action.mode === 'replace') { e.preventDefault(); e.stopImmediatePropagation(); } runAction(cur.action, node, e); }; h.__tmui = 1; node.addEventListener('click', h, true); })(r, el);
          }
        }
      });
      L.scripts.forEach(function (s) {
        if (!s.on || ran[s.id + ':' + s.code.length] || !bpOn(s.bp)) return; ran[s.id + ':' + s.code.length] = 1;
        try { (new Function('game', 'page', s.code))(game(), PAGE); } catch (err) { console.warn('[page editor] script "' + s.name + '" failed:', err); }
      });
    } finally { busy = false; }
  }
  var styleEl = null;
  function apply() {
    if (OFF) return;
    if (!styleEl) { styleEl = d.createElement('style'); styleEl.id = 'tm-uilayout-css'; (d.head || d.documentElement).appendChild(styleEl); }
    styleEl.textContent = cssText();
    if (d.body) dom();
  }
  var t0 = 0, pend = false;
  function soon() { if (pend) return; pend = true; var wait = Math.max(0, 200 - (Date.now() - t0)); setTimeout(function () { pend = false; t0 = Date.now(); if (!OFF) dom(); }, wait); }
  function start() {
    apply();
    try { new MutationObserver(function (m) { if (busy) return; if (L.rules.length) soon(); }).observe(d.body, { childList: true, subtree: true }); } catch (_) {}
    w.addEventListener('resize', function () { soon(); });
  }
  function set(nl) {
    // restore anything the old rules changed, then apply the new set
    var old = L; L = { rules: [], scripts: [] };
    old.rules.forEach(function (r) { var k = '__tmui_' + r.id; q(selOf(r)).forEach(function (el) { if (k + 't' in el) { setText(el, el[k + 't']); delete el[k + 't']; } if (k + 'h' in el) { if (el[k + 'h'] == null) el.removeAttribute('title'); else el.setAttribute('title', el[k + 'h']); delete el[k + 'h']; } var ph = el[k + 'm']; if (ph && ph.parentNode) { ph.parentNode.insertBefore(el, ph); ph.remove(); delete el[k + 'm']; } }); if (r.add) { var a = d.querySelector('[data-tmui-add="' + r.id + '"]'); if (a) a.remove(); } });
    L = { rules: (nl && nl.rules) || [], scripts: (nl && nl.scripts) || [] }; apply();
  }
  w.TMUILayout = { page: PAGE, edit: EDIT, MQ: MQ, bpOn: bpOn, set: set, get: function () { return L; }, picking: false, rerun: function () { ran = {}; dom(); } };
  if (OFF) { console.info('[page editor] layout changes are off for this tab (?noui=0 to turn back on)'); return; }
  try { var c = JSON.parse(localStorage.getItem('tm-uil-' + PAGE) || 'null'); if (c && c.rules) L = c; } catch (_) {}
  if (d.readyState === 'loading') { apply(); d.addEventListener('DOMContentLoaded', start); } else start();
  if (!EDIT && GA.indexOf('http') === 0) fetch(GA + '/ui-layout?page=' + encodeURIComponent(PAGE)).then(function (r) { return r.json(); }).then(function (j) {
    if (!j || !j.ok) return; var nl = { rules: j.rules || [], scripts: j.scripts || [], ver: j.ver };
    try { localStorage.setItem('tm-uil-' + PAGE, JSON.stringify(nl)); } catch (_) {}
    if (JSON.stringify(nl.rules) !== JSON.stringify(L.rules) || JSON.stringify(nl.scripts) !== JSON.stringify(L.scripts)) set(nl);
  }).catch(function () {});
})(window, document);
