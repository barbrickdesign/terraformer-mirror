/* 🧩 Admin → Page editor (Ryan 2026-10-14)
   Open any page of the site in a phone / tablet / desktop preview, click an element to select it, then:
   drag it (move or reorder), hide it, change its text / tooltip / size / colours, add buttons or text,
   see the code attached to it (click handlers + where it appears in the source files), change what it does
   when clicked, and add small page scripts. Save a draft, preview it, then Publish so every player gets it.
   Changes are stored as layout rules (game-api uilayout.js) and applied by tm-uilayout.js — the source files
   are not edited. A player (or you) can turn every change off for one tab with ?noui=1 on the URL. */
(function (w, d) {
  'use strict';
  var cfg = w.RUNTIME_CONFIG || {}, GA = (cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api';
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  async function ga(method, path, body) {
    var sb = w.adminSb, r0 = sb ? await sb.auth.getSession() : null, ses = r0 && r0.data && r0.data.session;
    if (!ses) throw new Error('Sign in again.');
    var uid = 'sb_' + ses.user.id, url = GA + path + (method === 'GET' ? (path.indexOf('?') < 0 ? '?' : '&') + 'userId=' + encodeURIComponent(uid) : '');
    var r = await fetch(url, { method: method, headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + ses.access_token }, body: method === 'GET' ? undefined : JSON.stringify(Object.assign({ userId: uid }, body || {})) });
    var j = await r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); if (!j.ok) throw new Error(j.error || 'failed'); return j;
  }
  var PAGES = [['game', 'Game (map, panels, 3D camp)', './index.html'], ['updates', 'Game updates', './updates.html'], ['help', 'Help', './help.html'], ['gem-atlas', 'Mineral atlas', './gem-atlas.html'], ['tokenomics', 'Tokenomics', './tokenomics.html'], ['globe', '3D globe', './globe.html'], ['cave-experience', 'Cave', './cave-experience.html']];
  var VIEWS = [['phone', '📱 Phone', 390, 844], ['phonel', '📱 Phone sideways', 844, 390], ['tablet', '💊 Tablet', 820, 1180], ['laptop', '💻 Laptop', 1366, 768], ['desktop', '🖥 Desktop', 1920, 1080]];
  var CSSF = [['width', 'Width'], ['height', 'Height'], ['font-size', 'Font size'], ['color', 'Text colour'], ['background', 'Background'], ['padding', 'Padding'], ['margin', 'Margin'], ['border-radius', 'Rounded corners'], ['gap', 'Gap'], ['order', 'Order (flex)'], ['display', 'Display'], ['flex-wrap', 'Wrap'], ['opacity', 'Opacity'], ['z-index', 'Layer (z-index)']];
  var ST = { page: 'game', view: 'phone', all: false, mode: 'pick', drag: 'move', draft: { rules: [], scripts: [] }, saved: '', undo: [], sel: null, selRule: null, srcCache: {} };
  var F = null, W = null, D = null; // iframe, its window, its document

  function bpOfView() { var v = VIEWS.find(function (x) { return x[0] === ST.view; }); var wd = v[2]; return wd <= 600 ? 'mobile' : wd <= 1024 ? 'tablet' : 'desktop'; }
  function bpTarget() { return ST.all ? 'all' : bpOfView(); }
  function dirty() { return JSON.stringify(ST.draft) !== ST.saved; }
  function snapshot() { ST.undo.push(JSON.stringify(ST.draft)); if (ST.undo.length > 60) ST.undo.shift(); }
  function push() { try { if (W && W.TMUILayout) W.TMUILayout.set(JSON.parse(JSON.stringify(ST.draft))); } catch (_) {} if (ST.selSel && D) { try { var n = D.querySelector(ST.selSel); if (n) ST.sel = n; } catch (_) {} mark(); } status(); rulesList(); }
  function status() { var s = $('pe-status'); if (s) s.innerHTML = (dirty() ? '<span style="color:#ffb35c">● Unsaved changes</span>' : '<span style="color:#7cff9b">✓ Saved</span>') + ' · ' + ST.draft.rules.length + ' changes · ' + ST.draft.scripts.length + ' scripts · editing for <b>' + ({ all: 'all sizes', mobile: 'phones (≤600px)', tablet: 'tablets (601–1024px)', desktop: 'desktops (≥1025px)' })[bpTarget()] + '</b>'; }
  function rid(p) { return (p || 'r') + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }

  // ───────────────────────────── shell
  function open() {
    if ($('pe-root')) { $('pe-root').style.display = 'flex'; return; }
    var r = d.createElement('div'); r.id = 'pe-root';
    r.style.cssText = 'position:fixed;inset:0;z-index:9000;background:#07080d;display:flex;flex-direction:column;color:#eee;font-family:system-ui,sans-serif;font-size:13px;';
    r.innerHTML = '<style>#pe-root .b{background:#1b1d27;border:1px solid #3a3d4d;color:#ddd;border-radius:7px;padding:5px 9px;cursor:pointer;font-size:12px;white-space:nowrap}#pe-root .b:hover{border-color:#ffd86b}#pe-root .b.on{background:#3d2f08;border-color:#ffd86b;color:#ffe9a8}#pe-root .b.go{background:#1e4d2e;border-color:#3fbf6a}#pe-root select,#pe-root input,#pe-root textarea{background:#0d0f16;border:1px solid #333849;color:#eee;border-radius:6px;padding:5px 7px;font-size:12px;box-sizing:border-box}#pe-root textarea{font-family:ui-monospace,Consolas,monospace;width:100%}#pe-root .lbl{font-size:11px;color:#99a;margin:7px 0 2px}#pe-root pre{white-space:pre-wrap;word-break:break-word;font-size:11px;background:#0d0f16;border:1px solid #23263a;border-radius:6px;padding:6px;max-height:220px;overflow:auto;margin:4px 0}#pe-root .tabb{flex:1;padding:7px;border:0;border-bottom:2px solid transparent;background:none;color:#aaa;cursor:pointer;font-weight:700}#pe-root .tabb.on{color:#ffd86b;border-color:#ffd86b}#pe-root .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}</style>'
      + '<div class="row" style="padding:8px 10px;border-bottom:1px solid #23263a;background:#0c0e15">'
      + '<b style="color:#ffd86b;font-size:15px;margin-right:6px">🧩 Page editor</b>'
      + '<select id="pe-page">' + PAGES.map(function (p) { return '<option value="' + p[0] + '">' + p[1] + '</option>'; }).join('') + '</select>'
      + '<span id="pe-views" class="row"></span>'
      + '<label style="font-size:12px" title="Off: your change only applies to the screen size you are previewing. On: every screen size."><input type="checkbox" id="pe-all"> all sizes</label>'
      + '<span style="width:1px;height:20px;background:#333;margin:0 4px"></span>'
      + '<button class="b on" id="pe-m-pick" title="Click elements to select them (the page does not react)">👆 Select</button><button class="b" id="pe-m-use" title="Use the page normally — e.g. open a panel or the 3D camp — then switch back to Select">✋ Use page</button>'
      + '<select id="pe-drag" title="What dragging a selected element does"><option value="move">Drag = nudge position</option><option value="order">Drag = move to another spot</option></select>'
      + '<span style="flex:1"></span><span id="pe-status" style="font-size:12px;color:#aaa"></span>'
      + '<button class="b" id="pe-undo">↶ Undo</button><button class="b" id="pe-reload">⟳ Reload page</button><button class="b" id="pe-hist">🕘 History</button><button class="b" id="pe-save">💾 Save draft</button><button class="b go" id="pe-pub">🚀 Publish</button><button class="b" id="pe-close">✕ Close</button></div>'
      + '<div style="flex:1;display:flex;min-height:0">'
      + '<div id="pe-stage" style="flex:1;overflow:auto;display:flex;align-items:flex-start;justify-content:center;padding:14px;background:repeating-conic-gradient(#0b0c12 0% 25%,#0e1018 0% 50%) 50%/24px 24px"><div id="pe-frame-wrap" style="position:relative;box-shadow:0 0 0 1px #333,0 10px 40px #000;border-radius:10px;overflow:hidden;background:#000"></div></div>'
      + '<div style="width:360px;border-left:1px solid #23263a;display:flex;flex-direction:column;background:#0b0c12;min-height:0">'
      + '<div class="row" style="border-bottom:1px solid #23263a;gap:0"><button class="tabb on" data-t="edit">Edit</button><button class="tabb" data-t="code">Code</button><button class="tabb" data-t="rules">Changes</button><button class="tabb" data-t="scripts">Scripts</button></div>'
      + '<div id="pe-side" style="flex:1;overflow:auto;padding:10px"></div></div></div>';
    d.body.appendChild(r);
    $('pe-views').innerHTML = VIEWS.map(function (v) { return '<button class="b' + (v[0] === ST.view ? ' on' : '') + '" data-v="' + v[0] + '" title="' + v[2] + '×' + v[3] + '">' + v[1] + '</button>'; }).join('');
    $('pe-views').querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { ST.view = b.getAttribute('data-v'); $('pe-views').querySelectorAll('[data-v]').forEach(function (x) { x.classList.toggle('on', x === b); }); size(); status(); }; });
    $('pe-all').onchange = function () { ST.all = this.checked; status(); if (ST.sel) side(); };
    $('pe-m-pick').onclick = function () { mode('pick'); }; $('pe-m-use').onclick = function () { mode('use'); };
    $('pe-drag').onchange = function () { ST.drag = this.value; };
    $('pe-undo').onclick = function () { if (!ST.undo.length) return; ST.draft = JSON.parse(ST.undo.pop()); push(); side(); };
    $('pe-reload').onclick = function () { loadFrame(); };
    $('pe-save').onclick = function () { save(false); }; $('pe-pub').onclick = function () { save(true); };
    $('pe-hist').onclick = hist;
    $('pe-close').onclick = function () { if (dirty() && !confirm('You have unsaved changes. Close anyway? (They stay in this editor until you reload the admin page.)')) return; r.style.display = 'none'; };
    $('pe-page').onchange = function () { var v = this.value; if (dirty() && !confirm('Unsaved changes on this page will be lost. Switch page?')) { this.value = ST.page; return; } ST.page = v; loadPage(); };
    r.querySelectorAll('.tabb').forEach(function (b) { b.onclick = function () { r.querySelectorAll('.tabb').forEach(function (x) { x.classList.toggle('on', x === b); }); ST.tab = b.getAttribute('data-t'); side(); }; });
    ST.tab = 'edit';
    w.addEventListener('resize', size);
    loadPage();
  }
  function mode(m) { ST.mode = m; $('pe-m-pick').classList.toggle('on', m === 'pick'); $('pe-m-use').classList.toggle('on', m === 'use'); if (W && W.TMUILayout) W.TMUILayout.picking = m === 'pick'; if (m === 'use') hl(null); }
  function size() {
    var v = VIEWS.find(function (x) { return x[0] === ST.view; }), st = $('pe-stage'), wrap = $('pe-frame-wrap'); if (!F || !st) return;
    var avW = st.clientWidth - 28, avH = st.clientHeight - 28, sc = Math.min(1, avW / v[2], Math.max(0.35, avH / v[3]));
    F.style.width = v[2] + 'px'; F.style.height = v[3] + 'px'; F.style.transform = 'scale(' + sc + ')'; F.style.transformOrigin = '0 0';
    wrap.style.width = Math.round(v[2] * sc) + 'px'; wrap.style.height = Math.round(v[3] * sc) + 'px';
  }

  // ───────────────────────────── load / save
  async function loadPage() {
    $('pe-side').innerHTML = 'Loading…';
    try { var r = await ga('GET', '/admin/ui-layout?page=' + ST.page); ST.draft = { rules: (r.draft && r.draft.rules) || [], scripts: (r.draft && r.draft.scripts) || [] }; ST.pubVer = (r.published && r.published.ver) || 0; }
    catch (e) { ST.draft = { rules: [], scripts: [] }; alert('Could not load saved layout: ' + e.message); }
    ST.saved = JSON.stringify(ST.draft); ST.undo = []; ST.sel = null; loadFrame(); side(); status();
  }
  function loadFrame() {
    var p = PAGES.find(function (x) { return x[0] === ST.page; }), wrap = $('pe-frame-wrap');
    wrap.innerHTML = ''; F = d.createElement('iframe'); F.style.cssText = 'border:0;display:block;background:#000';
    F.src = p[2] + '?uiedit=1&t=' + Date.now(); wrap.appendChild(F); size(); ST.sel = null;
    F.onload = function () {
      W = F.contentWindow; D = F.contentDocument;
      var tries = 0; (function wait() { if (W.TMUILayout) { push(); mode(ST.mode); hook(); } else if (tries++ < 50) setTimeout(wait, 200); else { hook(); $('pe-side').innerHTML = '<div style="color:#ffb35c">This page does not load the layout script yet, so changes cannot preview here.</div>'; } })();
    };
  }
  async function save(pub) {
    if (pub && !confirm('Publish these changes to every player on “' + ST.page + '”?\n\nTip: if something breaks, open the page with ?noui=1 to switch your changes off for that tab, then use History to go back.')) return;
    try { var r = await ga('POST', '/admin/ui-layout', { page: ST.page, rules: ST.draft.rules, scripts: ST.draft.scripts, publish: !!pub }); ST.saved = JSON.stringify(ST.draft); status(); toast(pub ? '🚀 Published v' + r.ver + ' — players get it within a minute' : '💾 Draft saved'); }
    catch (e) { alert(e.message); }
  }
  async function hist() {
    try { var r = await ga('GET', '/admin/ui-layout?page=' + ST.page);
      var h = '<div style="font-weight:800;color:#ffd86b;margin-bottom:6px">🕘 Published versions — ' + esc(ST.page) + '</div><div style="font-size:12px;color:#aaa;margin-bottom:6px">Live now: v' + ((r.published && r.published.ver) || 0) + (r.published && r.published.at ? ' · ' + new Date(r.published.at).toLocaleString() : '') + '</div>'
        + (r.history || []).map(function (x) { return '<div class="row" style="padding:5px 0;border-top:1px solid #222"><span style="flex:1">v' + x.ver + ' · ' + new Date(x.at).toLocaleString() + ' · ' + x.rules + ' changes, ' + x.scripts + ' scripts</span><button class="b" data-rv="' + x.ver + '">Restore</button></div>'; }).join('')
        + '<div class="row" style="padding:5px 0;border-top:1px solid #222"><span style="flex:1">Original page (no changes)</span><button class="b" data-rv="0">Restore</button></div>';
      ST.tab = 'hist'; $('pe-side').innerHTML = h;
      $('pe-side').querySelectorAll('[data-rv]').forEach(function (b) { b.onclick = async function () { if (!confirm('Publish v' + b.getAttribute('data-rv') + ' again for everyone?')) return; try { await ga('POST', '/admin/ui-layout/revert', { page: ST.page, ver: Number(b.getAttribute('data-rv')) }); toast('Restored'); loadPage(); } catch (e) { alert(e.message); } }; });
    } catch (e) { alert(e.message); }
  }
  function toast(m) { var t = d.createElement('div'); t.textContent = m; t.style.cssText = 'position:fixed;bottom:18px;left:50%;transform:translateX(-50%);background:#1e4d2e;color:#fff;padding:9px 16px;border-radius:20px;z-index:9999;font-weight:700'; d.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600); }

  // ───────────────────────────── selecting inside the preview
  var box = null, line = null;
  function hl(el) {
    if (!D) return; if (!box || !D.contains(box)) { box = D.createElement('div'); box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;border:1px dashed #7cc8ff;background:rgba(124,200,255,.08);transition:all .05s'; box.setAttribute('data-tmui-ui', '1'); D.documentElement.appendChild(box); }
    if (!el) { box.style.display = 'none'; return; } var r = el.getBoundingClientRect(); box.style.display = 'block'; box.style.left = r.left + 'px'; box.style.top = r.top + 'px'; box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
  }
  function showLine(r, where, horiz) {
    if (!line || !D.contains(line)) { line = D.createElement('div'); line.setAttribute('data-tmui-ui', '1'); line.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;background:#ffd86b;box-shadow:0 0 6px #ffd86b'; D.documentElement.appendChild(line); }
    if (!r) { line.style.display = 'none'; return; } line.style.display = 'block';
    if (where === 'append') { line.style.left = r.left + 'px'; line.style.top = r.top + 'px'; line.style.width = r.width + 'px'; line.style.height = r.height + 'px'; line.style.background = 'rgba(255,216,107,.18)'; line.style.outline = '2px solid #ffd86b'; return; }
    line.style.background = '#ffd86b'; line.style.outline = '';
    if (horiz) { line.style.left = (where === 'before' ? r.left - 2 : r.right - 1) + 'px'; line.style.top = r.top + 'px'; line.style.width = '3px'; line.style.height = r.height + 'px'; }
    else { line.style.left = r.left + 'px'; line.style.top = (where === 'before' ? r.top - 2 : r.bottom - 1) + 'px'; line.style.width = r.width + 'px'; line.style.height = '3px'; }
  }
  function isUi(el) { return !el || el.nodeType !== 1 || el === D.documentElement || el === D.body || el.hasAttribute('data-tmui-ui'); }
  function cesc(s) { return (W.CSS && W.CSS.escape) ? W.CSS.escape(s) : String(s).replace(/([^\w-])/g, '\\$1'); }
  function uniq(s) { try { return D.querySelectorAll(s).length === 1; } catch (_) { return false; } }
  function selFor(el) {
    var a = el.getAttribute('data-tmui-add'); if (a) return '[data-tmui-add="' + a + '"]';
    if (el.id && uniq('#' + cesc(el.id))) return '#' + cesc(el.id);
    var parts = [], cur = el;
    while (cur && cur.nodeType === 1 && cur !== D.body && cur !== D.documentElement) {
      if (cur.id && uniq('#' + cesc(cur.id))) { parts.unshift('#' + cesc(cur.id)); break; }
      var tag = cur.tagName.toLowerCase(), part = tag, p = cur.parentElement;
      var cls = Array.prototype.filter.call(cur.classList, function (c) { return !/^(tmui|active|on|open|sel|show|hidden|hover|is-)/.test(c) && !/\d{3,}/.test(c); }).slice(0, 2);
      if (cls.length) part += '.' + cls.map(cesc).join('.');
      if (p) { var sib = Array.prototype.filter.call(p.children, function (x) { return x.tagName === cur.tagName; }); if (sib.length > 1) part += ':nth-of-type(' + (sib.indexOf(cur) + 1) + ')'; }
      parts.unshift(part); cur = p;
      if (parts.length >= 2 && uniq(parts.join(' > '))) break;
    }
    if (!cur || cur === D.body) parts.unshift('body');
    return parts.join(' > ');
  }
  function hook() {
    if (!D || D.__peHooked) return; D.__peHooked = 1;
    var drag = null;
    D.addEventListener('mousemove', function (e) {
      if (ST.mode !== 'pick') return;
      if (drag) { dragMove(drag, e); return; }
      var el = e.target; if (isUi(el)) { hl(null); return; } hl(el);
    }, true);
    D.addEventListener('mousedown', function (e) {
      if (ST.mode !== 'pick' || e.button !== 0) return; var el = e.target; if (isUi(el)) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (ST.sel && (el === ST.sel || ST.sel.contains(el))) { drag = { x: e.clientX, y: e.clientY, el: ST.sel, started: false }; }
    }, true);
    D.addEventListener('mouseup', function (e) {
      if (ST.mode !== 'pick') return; e.preventDefault(); e.stopImmediatePropagation();
      if (drag) { var dd = drag; drag = null; if (dd.started) { dragEnd(dd, e); return; } }
    }, true);
    D.addEventListener('click', function (e) {
      if (ST.mode !== 'pick') return; e.preventDefault(); e.stopImmediatePropagation();
      var el = e.target; if (isUi(el)) return; if (!(ST.justDragged && Date.now() - ST.justDragged < 300)) select(el);
    }, true);
    ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'dblclick', 'contextmenu'].forEach(function (t) { D.addEventListener(t, function (e) { if (ST.mode === 'pick' && !isUi(e.target)) { e.stopImmediatePropagation(); if (t !== 'pointerdown' && t !== 'pointerup') e.preventDefault(); } }, true); });
    D.addEventListener('keydown', function (e) { keys(e); }, true); d.addEventListener('keydown', function (e) { if ($('pe-root') && $('pe-root').style.display !== 'none' && !/INPUT|TEXTAREA|SELECT/.test((d.activeElement || {}).tagName || '')) keys(e); });
    W.addEventListener('scroll', function () { if (ST.sel) mark(); }, true);
  }
  function keys(e) {
    if (!ST.sel || ST.mode !== 'pick') return; var k = e.key, n = e.shiftKey ? 10 : 1;
    if (/^Arrow/.test(k)) { e.preventDefault(); var r = ruleFor(true); snapshot(); r.dx = (r.dx || 0) + (k === 'ArrowLeft' ? -n : k === 'ArrowRight' ? n : 0); r.dy = (r.dy || 0) + (k === 'ArrowUp' ? -n : k === 'ArrowDown' ? n : 0); push(); side(); }
    else if (k === 'Escape') { select(null); }
  }
  function dragMove(dd, e) {
    var dx = e.clientX - dd.x, dy = e.clientY - dd.y;
    if (!dd.started && Math.abs(dx) + Math.abs(dy) < 5) return;
    if (!dd.started) { dd.started = true; var r0 = ruleFor(false); dd.ox = (r0 && r0.dx) || 0; dd.oy = (r0 && r0.dy) || 0; dd.prevT = dd.el.style.translate; }
    if (ST.drag === 'move') { dd.el.style.setProperty('translate', (dd.ox + dx) + 'px ' + (dd.oy + dy) + 'px', 'important'); mark(); return; }
    // reorder: find drop target under pointer
    dd.el.style.pointerEvents = 'none'; var t = D.elementFromPoint(e.clientX, e.clientY); dd.el.style.pointerEvents = '';
    if (!t || isUi(t) || dd.el.contains(t)) { showLine(null); dd.target = null; return; }
    var r = t.getBoundingClientRect(), ps = W.getComputedStyle(t.parentElement || t), horiz = /flex/.test(ps.display) && !/column/.test(ps.flexDirection) || /inline/.test(W.getComputedStyle(t).display);
    var where = e.altKey ? 'append' : (horiz ? (e.clientX < r.left + r.width / 2 ? 'before' : 'after') : (e.clientY < r.top + r.height / 2 ? 'before' : 'after'));
    dd.target = t; dd.where = where; showLine(r, where, horiz); hl(t);
  }
  function dragEnd(dd, e) {
    ST.justDragged = Date.now(); showLine(null);
    if (ST.drag === 'move') { var r = ruleFor(true); snapshot(); r.dx = Math.round(dd.ox + e.clientX - dd.x); r.dy = Math.round(dd.oy + e.clientY - dd.y); dd.el.style.translate = dd.prevT || ''; push(); side(); return; }
    if (!dd.target) return; var rr = ruleFor(true); snapshot(); rr.move = { ref: selFor(dd.target), where: dd.where }; push(); setTimeout(function () { mark(); side(); }, 50);
  }
  function mark() { if (!D) return; Array.prototype.forEach.call(D.querySelectorAll('.tmui-sel'), function (x) { x.classList.remove('tmui-sel'); }); if (ST.sel && D.contains(ST.sel)) { ST.sel.classList.add('tmui-sel'); } }
  function select(el) {
    ST.sel = el; ST.selSel = el ? selFor(el) : null; mark(); hl(null);
    if (ST.tab === 'rules' || ST.tab === 'scripts' || ST.tab === 'hist') { ST.tab = 'edit'; $('pe-root').querySelectorAll('.tabb').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-t') === 'edit'); }); }
    side();
  }
  /** the change entry for the selected element at the current screen size (create = make one if missing) */
  function ruleFor(create) {
    if (!ST.selSel) return null; var bp = bpTarget(), addId = (ST.selSel.match(/^\[data-tmui-add="([^"]+)"\]$/) || [])[1];
    if (addId) return ST.draft.rules.find(function (r) { return r.id === addId; }) || null;
    var r = ST.draft.rules.find(function (x) { return x.sel === ST.selSel && x.bp === bp && !x.add; });
    if (!r && create) { r = { id: rid(), sel: ST.selSel, bp: bp }; ST.draft.rules.push(r); }
    return r;
  }
  function clean(r) { if (!r || r.add) return; var keys = Object.keys(r).filter(function (k) { return !/^(id|sel|bp|note)$/.test(k); }); if (r.css && !Object.keys(r.css).length) { delete r.css; keys = keys.filter(function (k) { return k !== 'css'; }); } if (!keys.length) ST.draft.rules = ST.draft.rules.filter(function (x) { return x !== r; }); }

  // ───────────────────────────── side panel
  function side() {
    var s = $('pe-side'); if (!s) return;
    if (ST.tab === 'rules') return rulesList(true);
    if (ST.tab === 'scripts') return scripts();
    if (ST.tab === 'hist') return;
    if (!ST.sel) { s.innerHTML = '<div style="color:#aaa;line-height:1.6">👆 <b>Click anything</b> in the preview to select it.<br>• Drag a selected element to nudge it (or switch to “move to another spot” to drop it before/after another element; hold <b>Alt</b> to drop it inside).<br>• Arrow keys nudge 1px (Shift = 10px).<br>• Use <b>✋ Use page</b> to open panels or the 3D camp, then switch back to <b>👆 Select</b>.<br>• Pick a screen size at the top; changes apply only to that size unless “all sizes” is ticked.<br><br><b>Safety:</b> nothing reaches players until you press 🚀 Publish. If a published change breaks a page, open it with <code>?noui=1</code> and restore an older version in 🕘 History.</div>'; return; }
    if (ST.tab === 'code') return code();
    var el = ST.sel, r = ruleFor(false) || {}, cs = W.getComputedStyle(el), added = !!r.add;
    var h = '<div style="font-size:11px;color:#7cc8ff;word-break:break-all;margin-bottom:4px">' + esc(ST.selSel) + '</div>'
      + '<div class="row"><button class="b" id="pe-par">⬆ Parent</button><button class="b" id="pe-kid">⬇ Child</button><button class="b" id="pe-prev">◀</button><button class="b" id="pe-next">▶</button><button class="b" id="pe-csel" title="Edit the selector (e.g. to change every matching element)">✎ selector</button></div>'
      + '<div class="row" style="margin-top:8px"><button class="b' + (r.hide ? ' on' : '') + '" id="pe-hide">' + (r.hide ? '👁 Show again' : '🙈 Hide') + '</button>' + (added ? '<button class="b" id="pe-del">🗑 Delete added element</button>' : '') + '<button class="b" id="pe-reset">↺ Reset this element</button></div>'
      + '<div class="row" style="margin-top:6px">Add after this: <button class="b" data-add="button">+ Button</button><button class="b" data-add="div">+ Text</button><button class="b" data-add="a">+ Link</button></div>'
      + (r.move ? '<div style="font-size:11px;color:#ffcf8a;margin-top:6px">Moved ' + r.move.where + ' ' + esc(r.move.ref) + ' <button class="b" id="pe-unmove">undo move</button></div>' : '')
      + '<div class="lbl">Text</div><textarea id="pe-text" rows="2" placeholder="' + esc((el.children.length ? '' : el.textContent).slice(0, 80)) + '">' + esc(r.text != null ? r.text : (added ? r.add.text : '')) + '</textarea>'
      + '<div class="lbl">Tooltip</div><input id="pe-title" style="width:100%" value="' + esc(r.title != null ? r.title : (el.getAttribute('title') || '')) + '">'
      + '<div class="lbl">Nudge (px) — x / y</div><div class="row"><input id="pe-dx" type="number" style="width:80px" value="' + (r.dx || 0) + '"><input id="pe-dy" type="number" style="width:80px" value="' + (r.dy || 0) + '"></div>'
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 8px">' + CSSF.map(function (f) { var v = r.css && r.css[f[0]] != null ? r.css[f[0]] : ''; return '<label><div class="lbl">' + f[1] + '</div><input data-css="' + f[0] + '" style="width:100%" value="' + esc(v) + '" placeholder="' + esc(String(cs.getPropertyValue(f[0]) || '').slice(0, 28)) + '"></label>'; }).join('') + '</div>'
      + '<div class="lbl">Extra CSS (e.g. <code>border:1px solid gold; box-shadow:none</code>)</div><textarea id="pe-raw" rows="2">' + esc(r.rawCss || '') + '</textarea>'
      + '<div class="lbl">Size now: ' + Math.round(el.getBoundingClientRect().width) + '×' + Math.round(el.getBoundingClientRect().height) + 'px · applies to: <b>' + (r.bp || bpTarget()) + '</b></div>';
    s.innerHTML = h;
    var nav = function (n) { if (n && !isUi(n)) select(n); };
    $('pe-par').onclick = function () { nav(el.parentElement !== D.body ? el.parentElement : null); };
    $('pe-kid').onclick = function () { nav(el.firstElementChild); }; $('pe-prev').onclick = function () { nav(el.previousElementSibling); }; $('pe-next').onclick = function () { nav(el.nextElementSibling); };
    $('pe-csel').onclick = function () { var v = prompt('Selector (CSS). Every element that matches gets this change:', ST.selSel); if (!v) return; try { var m = D.querySelector(v); if (!m) return alert('Nothing matches that.'); var rr = ruleFor(false); if (rr && !rr.add) { snapshot(); rr.sel = v; push(); } ST.selSel = v; ST.sel = m; mark(); side(); } catch (e) { alert('Not a valid selector'); } };
    $('pe-hide').onclick = function () { var rr = ruleFor(true); snapshot(); if (rr.hide) delete rr.hide; else rr.hide = true; clean(rr); push(); side(); };
    $('pe-reset').onclick = function () { var rr = ruleFor(false); if (!rr) return; snapshot(); if (rr.add) { rr.css = {}; delete rr.dx; delete rr.dy; delete rr.rawCss; delete rr.hide; } else ST.draft.rules = ST.draft.rules.filter(function (x) { return x !== rr; }); push(); side(); };
    if ($('pe-del')) $('pe-del').onclick = function () { snapshot(); ST.draft.rules = ST.draft.rules.filter(function (x) { return x !== r; }); push(); select(null); };
    if ($('pe-unmove')) $('pe-unmove').onclick = function () { var rr = ruleFor(false); snapshot(); delete rr.move; clean(rr); push(); side(); };
    s.querySelectorAll('[data-add]').forEach(function (b) { b.onclick = function () { var tag = b.getAttribute('data-add'), id = rid('a'); snapshot();
      ST.draft.rules.push({ id: id, sel: '', bp: bpTarget(), add: { tag: tag, text: tag === 'button' ? 'New button' : tag === 'a' ? 'New link' : 'New text', ref: ST.selSel, where: 'after' }, css: tag === 'button' ? { padding: '6px 12px', 'border-radius': '8px', background: '#3d2f08', color: '#ffe9a8', border: '1px solid #ffd86b', cursor: 'pointer' } : {}, action: { type: 'none', mode: 'add', value: '' } });
      push(); setTimeout(function () { var n = D.querySelector('[data-tmui-add="' + id + '"]'); if (n) select(n); else toast('Added — it will appear when that spot is on screen'); }, 120); }; });
    var deb = null, upd = function (fn) { clearTimeout(deb); deb = setTimeout(function () { var rr = ruleFor(true); snapshot(); fn(rr); clean(rr); push(); }, 250); };
    $('pe-text').oninput = function () { var v = this.value; upd(function (rr) { if (rr.add) rr.add.text = v; else if (v === '') delete rr.text; else rr.text = v; }); };
    $('pe-title').oninput = function () { var v = this.value; upd(function (rr) { if (v === (el.getAttribute('title') || '') && rr.title == null) return; rr.title = v; }); };
    $('pe-dx').oninput = $('pe-dy').oninput = function () { var x = Number($('pe-dx').value) || 0, y = Number($('pe-dy').value) || 0; upd(function (rr) { if (x || y) { rr.dx = x; rr.dy = y; } else { delete rr.dx; delete rr.dy; } }); };
    s.querySelectorAll('[data-css]').forEach(function (inp) { inp.oninput = function () { var k = inp.getAttribute('data-css'), v = inp.value.trim(); upd(function (rr) { rr.css = rr.css || {}; if (v) rr.css[k] = v; else delete rr.css[k]; }); }; });
    $('pe-raw').oninput = function () { var v = this.value.trim(); upd(function (rr) { if (v) rr.rawCss = v; else delete rr.rawCss; }); };
  }

  // ───────────────────────────── code view
  function fnSrc(f) { try { var s = String(f); return s.length > 1800 ? s.slice(0, 1800) + '\n… (' + s.length + ' chars)' : s; } catch (_) { return '?'; } }
  function code() {
    var s = $('pe-side'), el = ST.sel, h = '', r = ruleFor(false) || {}, a = r.action || { type: 'none', mode: 'add', value: '' };
    h += '<div style="font-size:11px;color:#7cc8ff;word-break:break-all">' + esc(ST.selSel) + '</div>';
    h += '<div class="lbl">Element</div><pre>' + esc(el.outerHTML.replace(/\s+/g, ' ').slice(0, 500)) + '</pre>';
    // attached handlers on the element and its parents
    var hs = [], cur = el, depth = 0;
    while (cur && cur.nodeType === 1 && depth < 6) {
      var who = depth ? 'on parent ' + (cur.id ? '#' + cur.id : cur.tagName.toLowerCase() + (cur.className && typeof cur.className === 'string' ? '.' + cur.className.split(' ')[0] : '')) : 'on this element';
      ['onclick', 'oninput', 'onchange', 'onpointerdown', 'ontouchstart', 'onmousedown'].forEach(function (p) { if (typeof cur[p] === 'function') hs.push([who, p.slice(2), cur[p]]); });
      (cur.__tmL || []).forEach(function (x) { if (/click|pointer|touch|mouse|input|change|key/.test(x.t)) hs.push([who, x.t, x.fn]); });
      cur = cur.parentElement; depth++;
    }
    h += '<div class="lbl">Code that runs when it is used (' + hs.length + ')</div>' + (hs.length ? hs.map(function (x) { return '<details' + (x[0] === 'on this element' ? ' open' : '') + '><summary style="cursor:pointer;font-size:12px">' + esc(x[1]) + ' · ' + esc(x[0]) + '</summary><pre>' + esc(fnSrc(x[2])) + '</pre></details>'; }).join('') : '<div style="font-size:12px;color:#888">No click code attached (it may be a display only — see where it is updated below).</div>');
    h += '<div class="lbl">Where it appears in the source files</div><div id="pe-src" style="font-size:12px;color:#888">Searching…</div>';
    h += '<div style="margin-top:12px;padding-top:10px;border-top:1px solid #23263a"><b style="color:#ffd86b">When clicked</b> <span style="font-size:11px;color:#888">(applies to ' + (r.bp || bpTarget()) + ')</span>'
      + '<div class="row" style="margin-top:6px"><select id="pe-at"><option value="none">Keep as is</option><option value="panel">Open a panel</option><option value="click">Click another element</option><option value="url">Open a link</option><option value="js">Run code</option></select><select id="pe-am"><option value="add">…and also do the original</option><option value="replace">…instead of the original</option></select></div>'
      + '<textarea id="pe-av" rows="5" style="margin-top:6px" placeholder="panel: profile / market / shop …  ·  click: #selector  ·  link: https://…  ·  code: game.showToast(\'hi\')">' + esc(a.value || '') + '</textarea>'
      + '<div style="font-size:11px;color:#888">In code you can use <code>game</code> (the game API, e.g. <code>game._showPanel(\'market\')</code>, <code>game.getPlayer()</code>), <code>el</code> and <code>event</code>.</div>'
      + '<div class="row" style="margin-top:6px"><button class="b" id="pe-atest">▶ Test now</button><button class="b go" id="pe-aset">Set</button></div></div>';
    s.innerHTML = h; $('pe-at').value = a.type; $('pe-am').value = a.mode || 'add';
    $('pe-aset').onclick = function () { var rr = ruleFor(true); snapshot(); var t = $('pe-at').value; if (t === 'none') delete rr.action; else rr.action = { type: t, mode: $('pe-am').value, value: $('pe-av').value }; clean(rr); push(); toast('Click action set — test it with ✋ Use page'); };
    $('pe-atest').onclick = function () { var t = $('pe-at').value, v = $('pe-av').value; try { if (t === 'js') (new W.Function('game', 'el', 'event', v))(W.cfgGame, el, null); else if (t === 'panel') W.cfgGame && W.cfgGame._showPanel(v); else if (t === 'click') { var x = D.querySelector(v); if (x) x.click(); else alert('Nothing matches ' + v); } else if (t === 'url') alert('Would open ' + v); } catch (e) { alert('Error: ' + e.message); } };
    findSrc(el);
  }
  async function findSrc(el) {
    var terms = [];
    if (el.id) terms.push(el.id);
    var cls = el.className && typeof el.className === 'string' ? el.className.split(/\s+/).filter(function (c) { return c && !/^tmui/.test(c); }) : []; if (!el.id && cls[0]) terms.push(cls[0]);
    if (!terms.length) { var tx = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24); if (tx.length > 3) terms.push(tx); }
    if (!terms.length) { $('pe-src').textContent = 'No id, class or text to search for — select a parent.'; return; }
    var files = Array.prototype.map.call(D.scripts, function (x) { return x.src; }).filter(function (u) { return u && u.indexOf(location.origin) === 0; });
    var p = PAGES.find(function (x) { return x[0] === ST.page; }); files.unshift(new URL(p[2], location.href).href);
    var hits = [];
    for (var i = 0; i < files.length && hits.length < 25; i++) {
      var u = files[i].split('?')[0], txt = ST.srcCache[u];
      if (txt == null) { try { txt = await (await fetch(u, { cache: 'no-cache' })).text(); } catch (_) { txt = ''; } ST.srcCache[u] = txt; }
      var lines = txt.split('\n');
      for (var n = 0; n < lines.length && hits.length < 25; n++) { var L = lines[n]; if (terms.some(function (t) { return L.indexOf(t) >= 0; })) { var col = L.indexOf(terms.find(function (t) { return L.indexOf(t) >= 0; })); hits.push({ f: u.split('/').pop(), n: n + 1, s: L.slice(Math.max(0, col - 120), col + 220).trim() }); } }
    }
    var out = $('pe-src'); if (!out) return;
    out.innerHTML = hits.length ? '<div style="margin-bottom:4px">Searched for <b>' + esc(terms.join(', ')) + '</b>:</div>' + hits.map(function (x) { return '<div style="margin:4px 0"><b style="color:#ffd86b">' + esc(x.f) + ':' + x.n + '</b><pre style="max-height:90px">' + esc(x.s) + '</pre></div>'; }).join('') + '<div style="font-size:11px;color:#777">To change the source itself, send the file:line to Claude. Changes made here are applied on top of the source and don’t need a deploy.</div>' : 'Not found in this page’s files (it may be built from data).';
  }

  // ───────────────────────────── changes + scripts
  function rulesList(render) {
    if (ST.tab !== 'rules') return; var s = $('pe-side'); if (!s) return;
    var R = ST.draft.rules;
    s.innerHTML = '<div style="font-weight:800;color:#ffd86b;margin-bottom:6px">Changes on this page (' + R.length + ')</div>' + (R.length ? R.map(function (r, i) {
      var what = [r.add ? '➕ added ' + r.add.tag + ' “' + esc(r.add.text) + '”' : '', r.hide ? '🙈 hidden' : '', r.text != null ? '✎ text' : '', r.title != null ? 'tooltip' : '', r.css && Object.keys(r.css).length ? '🎨 ' + Object.keys(r.css).join(', ') : '', r.rawCss ? 'css' : '', (r.dx || r.dy) ? '↔ ' + (r.dx || 0) + ',' + (r.dy || 0) : '', r.move ? '⇄ ' + r.move.where : '', r.action ? '⚡ ' + r.action.type : ''].filter(Boolean).join(' · ');
      return '<div style="padding:6px 0;border-top:1px solid #1d2030"><div style="font-size:11px;color:#7cc8ff;word-break:break-all">' + esc(r.add ? '(after) ' + r.add.ref : r.sel) + '</div><div class="row"><span style="flex:1;font-size:12px">' + what + ' <span style="color:#888">[' + r.bp + ']</span></span><button class="b" data-go="' + i + '">Select</button><button class="b" data-rm="' + i + '">🗑</button></div></div>';
    }).join('') : '<div style="color:#888">No changes yet.</div>');
    s.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { var r = R[Number(b.getAttribute('data-go'))], el = D.querySelector(r.add ? '[data-tmui-add="' + r.id + '"]' : r.sel); if (!el) return alert('That element is not on screen right now (open the panel it lives in with ✋ Use page).'); if (r.bp !== 'all' && r.bp !== bpOfView()) toast('Note: this change is for ' + r.bp + ' screens'); el.scrollIntoView({ block: 'center' }); select(el); }; });
    s.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { snapshot(); R.splice(Number(b.getAttribute('data-rm')), 1); push(); rulesList(true); }; });
  }
  function scripts() {
    var s = $('pe-side'), S = ST.draft.scripts;
    s.innerHTML = '<div style="font-weight:800;color:#ffd86b">Page scripts</div><div style="font-size:11px;color:#999;margin:4px 0 8px">Small bits of JavaScript that run once when the page loads (for the chosen screen size). You can use <code>game</code> (game API) and <code>page</code>. They run for every player after you publish — keep them short and test them here first.</div>'
      + S.map(function (x, i) { return '<div style="border:1px solid #23263a;border-radius:8px;padding:7px;margin-bottom:8px"><div class="row"><input data-sn="' + i + '" value="' + esc(x.name) + '" style="flex:1"><select data-sb="' + i + '">' + ['all', 'mobile', 'tablet', 'desktop'].map(function (b) { return '<option' + (b === x.bp ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select><label style="font-size:12px"><input type="checkbox" data-so="' + i + '"' + (x.on ? ' checked' : '') + '> on</label></div><textarea data-sc="' + i + '" rows="6" style="margin-top:6px">' + esc(x.code) + '</textarea><div class="row" style="margin-top:4px"><button class="b" data-sr="' + i + '">▶ Run in preview</button><button class="b" data-sd="' + i + '">🗑 Delete</button></div></div>'; }).join('')
      + '<button class="b" id="pe-sadd">+ New script</button>';
    var upd = function (i, fn) { snapshot(); fn(S[i]); status(); };
    s.querySelectorAll('[data-sn]').forEach(function (e) { e.onchange = function () { upd(+e.getAttribute('data-sn'), function (x) { x.name = e.value; }); }; });
    s.querySelectorAll('[data-sb]').forEach(function (e) { e.onchange = function () { upd(+e.getAttribute('data-sb'), function (x) { x.bp = e.value; }); }; });
    s.querySelectorAll('[data-so]').forEach(function (e) { e.onchange = function () { upd(+e.getAttribute('data-so'), function (x) { x.on = e.checked; }); }; });
    s.querySelectorAll('[data-sc]').forEach(function (e) { e.onchange = function () { upd(+e.getAttribute('data-sc'), function (x) { x.code = e.value; }); }; });
    s.querySelectorAll('[data-sr]').forEach(function (e) { e.onclick = function () { var x = S[+e.getAttribute('data-sr')]; x.code = s.querySelector('[data-sc="' + e.getAttribute('data-sr') + '"]').value; try { (new W.Function('game', 'page', x.code))(W.cfgGame, ST.page); toast('Ran “' + x.name + '”'); } catch (err) { alert('Error: ' + err.message); } }; });
    s.querySelectorAll('[data-sd]').forEach(function (e) { e.onclick = function () { if (!confirm('Delete this script?')) return; snapshot(); S.splice(+e.getAttribute('data-sd'), 1); push(); scripts(); }; });
    $('pe-sadd').onclick = function () { snapshot(); S.push({ id: rid('s'), name: 'New script', code: '// e.g. game.showToast && game.showToast("Welcome!")\n', on: false, bp: 'all' }); status(); scripts(); };
  }

  // ───────────────────────────── admin tab
  function inject() {
    var tabs = d.querySelector('.adm-tabs'); if (!tabs || $('tab-pageedit') || !$('tab-overview')) return;
    var host = $('tab-overview').parentNode;
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'pageedit'; b.textContent = '🧩 Page editor';
    (tabs.querySelector('[data-tab="devupdates"]') || tabs.lastChild).after(b);
    var t = d.createElement('div'); t.id = 'tab-pageedit'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><h3>🧩 Page editor</h3><div style="color:#aaa;font-size:13px;line-height:1.6">Rearrange, hide, restyle and retext anything on the game’s pages for phones, tablets and desktops; add buttons; see and change what buttons do; add small page scripts. Save drafts, preview, then publish — players get it within a minute, no deploy needed.<br><span style="color:#888;font-size:12px">Changes are applied on top of the site’s files. Turn them off for one tab with <code>?noui=1</code>; restore any earlier version from History.</span></div><button class="adm-btn" id="pe-open" style="margin-top:10px">Open the editor</button></div>';
    host.insertBefore(t, $('tab-players'));
    function show() { d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); }); d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); t.classList.add('active'); }
    b.addEventListener('click', show); $('pe-open').onclick = open;
    if (/#pageedit/.test(location.hash)) setTimeout(function () { show(); open(); }, 800);
  }
  var iv = setInterval(function () { inject(); if ($('tab-pageedit')) clearInterval(iv); }, 800);
  w.TMPageEditor = { open: open };
})(window, document);
