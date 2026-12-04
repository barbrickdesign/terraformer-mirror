/* 📰 Admin → Dev Updates: manage the public Game updates page (updates.html). Every release-note block on the page is
   listed here; hide it, or edit its title, date and lines. Changes go live without a site deploy (game-api
   /updates-overrides, applied by the page). */
(function (w, d) {
  'use strict';
  var cfg = w.RUNTIME_CONFIG || {}, GA = (cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api';
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  async function call(method, path, body) {
    var sb = w.adminSb, r0 = sb ? await sb.auth.getSession() : null, ses = r0 && r0.data && r0.data.session; if (!ses) throw new Error('Sign in again.');
    var uid = 'sb_' + ses.user.id, url = GA + path + (method === 'GET' ? (path.indexOf('?') < 0 ? '?' : '&') + 'userId=' + encodeURIComponent(uid) : '');
    var r = await fetch(url, { method: method, headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + ses.access_token }, body: method === 'GET' ? undefined : JSON.stringify(Object.assign({ userId: uid }, body || {})) });
    var j = await r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); if (!j.ok) throw new Error(j.error || 'failed'); return j;
  }
  function relId(title, date) { var s = String(title || '').trim() + '|' + String(date || '').trim(), x = 5381; for (var i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) >>> 0; return 'u' + x.toString(36); }
  var BLOCKS = [], OV = { hidden: [], edits: {} }, Q = '', SHOW = 'all';
  function itemsOf(rel) { return Array.prototype.map.call(rel.querySelectorAll('li'), function (li) { var t = li.querySelector('.tag'), tag = t ? t.textContent.trim() : ''; var c = li.cloneNode(true); var tt = c.querySelector('.tag'); if (tt) tt.remove(); var txt = c.innerHTML.replace(/<b>(.*?)<\/b>/g, '**$1**').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim(); return { tag: tag, text: txt }; }); }
  async function load() {
    var box = $('upm-list'); box.innerHTML = 'Loading…';
    try {
      var html = await (await fetch('./updates.html?_=' + Date.now())).text(), doc = new DOMParser().parseFromString(html, 'text/html');
      BLOCKS = Array.prototype.map.call(doc.querySelectorAll('.rel'), function (r) { var h = r.querySelector('h2'), dt = r.querySelector('.date'), title = h ? h.textContent.trim() : '', date = dt ? dt.textContent.trim() : ''; return { id: relId(title, date), title: title, date: date, items: itemsOf(r) }; });
      OV = await call('GET', '/updates-overrides'); draw();
    } catch (e) { box.innerHTML = '<span style="color:#f99">' + esc(e.message) + '</span>'; }
  }
  function draw() {
    var box = $('upm-list'), q = Q.toLowerCase();
    var list = BLOCKS.filter(function (b) { var hid = OV.hidden.indexOf(b.id) >= 0, ed = !!OV.edits[b.id]; if (SHOW === 'hidden' && !hid) return false; if (SHOW === 'edited' && !ed) return false; return !q || (b.title + ' ' + b.date + ' ' + b.items.map(function (i) { return i.text; }).join(' ')).toLowerCase().indexOf(q) >= 0; });
    $('upm-count').textContent = list.length + ' of ' + BLOCKS.length + ' updates · ' + OV.hidden.length + ' hidden · ' + Object.keys(OV.edits).length + ' edited';
    box.innerHTML = list.map(function (b) {
      var hid = OV.hidden.indexOf(b.id) >= 0, e = OV.edits[b.id], title = (e && e.title) || b.title, date = (e && e.date) || b.date, items = (e && e.items && e.items.length) ? e.items : b.items;
      return '<div class="du-entry" data-id="' + b.id + '" style="' + (hid ? 'opacity:.5;' : '') + '"><div class="du-entry-header"><span class="du-entry-title">' + esc(title) + '</span><span class="du-entry-meta">' + esc(date) + (hid ? ' · <b style="color:#ff8a8a">HIDDEN</b>' : '') + (e ? ' · <b style="color:#ffd86b">EDITED</b>' : '') + '</span>'
        + '<button class="adm-btn small" data-a="toggle">' + (hid ? '👁 Show' : '🙈 Hide') + '</button> <button class="adm-btn small" data-a="edit">✏️ Edit</button>' + (e ? ' <button class="adm-btn small" data-a="reset">↺ Original</button>' : '') + '</div>'
        + '<div class="du-entry-body" style="font-size:12px">' + items.map(function (it) { return '• ' + (it.tag ? '<b>[' + esc(it.tag) + ']</b> ' : '') + esc(it.text); }).join('<br>') + '</div><div class="upm-ed"></div></div>';
    }).join('') || '<span style="color:#888">Nothing matches.</span>';
  }
  async function act(id, a, el) {
    var b = BLOCKS.find(function (x) { return x.id === id; }); if (!b) return;
    try {
      if (a === 'toggle') { OV = await call('POST', '/admin/updates-overrides', { id: id, hidden: OV.hidden.indexOf(id) < 0 }); draw(); }
      else if (a === 'reset') { if (!confirm('Restore the original text of this update?')) return; OV = await call('POST', '/admin/updates-overrides', { id: id, edit: null }); draw(); }
      else if (a === 'edit') {
        var e = OV.edits[id] || {}, items = (e.items && e.items.length) ? e.items : b.items, ed = el.closest('.du-entry').querySelector('.upm-ed');
        ed.innerHTML = '<div style="margin-top:8px;padding:8px;border:1px solid rgba(255,216,107,.3);border-radius:8px">'
          + '<label class="adm-label">Title</label><input class="adm-input" data-f="title" value="' + esc(e.title || b.title) + '">'
          + '<label class="adm-label">Date</label><input class="adm-input" data-f="date" value="' + esc(e.date || b.date) + '">'
          + '<label class="adm-label">Lines — one per line. Start a line with [NEW], [IMPROVED], [FIX] or [SECURITY] for a tag; **text** makes it bold.</label>'
          + '<textarea class="adm-input" data-f="items" rows="' + Math.min(14, items.length + 2) + '" style="font-family:inherit;line-height:1.4">' + esc(items.map(function (it) { return (it.tag ? '[' + it.tag + '] ' : '') + it.text; }).join('\n')) + '</textarea>'
          + '<button class="adm-btn small green" data-a="save">💾 Save</button> <button class="adm-btn small" data-a="cancel">Cancel</button></div>';
      } else if (a === 'cancel') { el.closest('.upm-ed').innerHTML = ''; }
      else if (a === 'save') {
        var root = el.closest('.du-entry'), g = function (f) { return root.querySelector('[data-f="' + f + '"]').value; };
        var lines = g('items').split('\n').map(function (l) { l = l.trim(); if (!l) return null; var m = /^\[([A-Za-z]+)\]\s*(.*)$/.exec(l); return m ? { tag: m[1].toUpperCase(), text: m[2] } : { tag: '', text: l }; }).filter(Boolean);
        OV = await call('POST', '/admin/updates-overrides', { id: id, edit: { title: g('title'), date: g('date'), items: lines } }); draw();
      }
    } catch (err) { alert(err.message); }
  }
  function inject() {
    var tab = $('tab-devupdates'); if (!tab || $('upm-card')) return;
    var c = d.createElement('div'); c.className = 'adm-card'; c.id = 'upm-card'; c.style.marginTop = '18px';
    c.innerHTML = '<h3>📰 Public “Game updates” page <button class="adm-btn small blue" id="upm-ref" style="float:right">↻ Reload</button></h3>'
      + '<div style="color:#888;font-size:12px;margin-bottom:8px">Every update players see on <a href="./updates.html" target="_blank" style="color:#ffd86b">updates.html</a>, newest first. Hide one or edit its title, date and lines — changes go live within about a minute, no site upload needed.</div>'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"><input class="adm-input" id="upm-q" placeholder="Search updates…" style="flex:1;min-width:180px;margin:0"><select class="adm-input" id="upm-show" style="width:auto;margin:0"><option value="all">All</option><option value="hidden">Hidden</option><option value="edited">Edited</option></select></div>'
      + '<div id="upm-count" style="color:#aaa;font-size:12px;margin-bottom:6px"></div><div id="upm-list" style="max-height:70vh;overflow:auto"></div>';
    tab.insertBefore(c, tab.children[1] || null);
    $('upm-ref').onclick = load; $('upm-q').oninput = function () { Q = this.value; draw(); }; $('upm-show').onchange = function () { SHOW = this.value; draw(); };
    $('upm-list').addEventListener('click', function (e) { var bt = e.target.closest('[data-a]'); if (!bt) return; act(bt.closest('.du-entry').getAttribute('data-id'), bt.getAttribute('data-a'), bt); });
    var tb = d.querySelector('[data-tab="devupdates"]'); if (tb) tb.addEventListener('click', function () { if (!BLOCKS.length) load(); });
  }
  var iv = setInterval(function () { if ($('tab-devupdates')) { inject(); clearInterval(iv); } }, 700);
})(window, document);
