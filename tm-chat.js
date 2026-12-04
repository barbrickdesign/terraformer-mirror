/* \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
   tm-chat.js \u2014 global chat replies & @mentions, and the \ud83d\udd14 notification center.

   CHAT
   \u2022 Tap any message \u2192 Reply / @Mention / Profile. A reply quotes the message it answers (tap the quote
     to jump to it) and notifies its author.
   \u2022 Type @ in the chat box \u2192 a player list to pick from; the player you mention is notified.
   NOTIFICATIONS
   \u2022 \ud83d\udd14 bell in the header with an unread count. Replies, mentions, trade offers, plot & market sales,
     friends, investments and other game events land here; new ones pop up with a link to open them.
   \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */
(function (w) {
  'use strict';
  if (w.TMChat) return;
  var d = document;
  function G() { return w.cfgGame || null; }
  function api() { return G() && G()._api; }
  function me() { try { return G().getPlayer(); } catch (_) { return null; } }
  function toast(m, t) { try { G()._toast(m, t); } catch (_) { console.log(m); } }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function ago(ts) { var s = (Date.now() - Date.parse(ts)) / 1000; if (!(s >= 0)) return ''; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return Math.floor(s / 86400) + 'd ago'; }

  /* \u2500\u2500 styles \u2500\u2500 */
  var css = d.createElement('style'); css.id = 'tm-chat-css';
  css.textContent = [
    '.tmc-m{position:relative;padding:5px 6px;margin:1px 0;border-radius:7px;cursor:pointer;transition:background .2s}',
    '.tmc-m:hover{background:rgba(255,255,255,.04)}',
    '.tmc-m.tmc-flash{animation:tmcFlash 2.2s ease}',
    '@keyframes tmcFlash{0%,40%{background:rgba(255,216,107,.22)}100%{background:transparent}}',
    '.tmc-n{color:#ffd700;font-size:11px;font-weight:700}',
    '.tmc-t{color:#555;font-size:10px;margin-left:5px}',
    '.tmc-x{color:#ccc;font-size:12.5px;overflow-wrap:anywhere}',
    '.tmc-badge{display:inline-block;font:800 9px/1 system-ui;letter-spacing:.4px;padding:2px 5px;border-radius:6px;margin-left:5px;vertical-align:1px}',
    '.tmc-q{display:block;margin:2px 0 3px;padding:3px 7px;border-left:2px solid #6b5a2a;background:rgba(255,216,107,.05);border-radius:0 6px 6px 0;color:#9a8f78;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.tmc-q b{color:#cbbd9c}',
    '.tmc-at{color:#ffd86b;font-weight:700}.tmc-at.me{background:rgba(255,216,107,.18);border-radius:4px;padding:0 3px}',
    '.tmc-me-hit{box-shadow:inset 3px 0 0 #ffd86b}',
    '.tmc-rb{position:absolute;right:6px;top:4px;font-size:11px;color:#8fb0c8;background:rgba(10,15,26,.9);border:1px solid rgba(143,176,200,.3);border-radius:6px;padding:1px 6px;opacity:0;transition:opacity .15s}',
    '.tmc-m:hover .tmc-rb{opacity:1}@media (hover:none){.tmc-rb{opacity:.75}}',
    '.tmc-bar{display:none;align-items:center;gap:6px;margin:0 0 5px;padding:5px 8px;background:rgba(255,216,107,.07);border:1px solid rgba(255,216,107,.25);border-radius:8px;color:#cbbd9c;font-size:11.5px}',
    '.tmc-bar span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tmc-bar button{background:none;border:0;color:#ff9b9b;font-size:14px;cursor:pointer}',
    '.tmc-ac{position:fixed;z-index:100950;background:#0b0f16;border:1px solid rgba(255,216,107,.35);border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.6);max-height:220px;overflow-y:auto;min-width:200px;font:13px system-ui,sans-serif}',
    '.tmc-ac div{padding:8px 10px;cursor:pointer;color:#ddd;display:flex;gap:8px;align-items:center}.tmc-ac div.on,.tmc-ac div:hover{background:rgba(255,216,107,.12)}.tmc-ac small{color:#888}',
    '.tmc-menu{position:fixed;z-index:100960;background:#0b0f16;border:1px solid rgba(255,216,107,.35);border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.6);overflow:hidden;font:13px system-ui,sans-serif;min-width:170px}',
    '.tmc-menu button{display:block;width:100%;text-align:left;background:none;border:0;color:#e9e2cf;padding:10px 14px;cursor:pointer;font:600 13px system-ui}.tmc-menu button:hover{background:rgba(255,216,107,.12)}',
    /* notification center */
    '#tm-bell{position:relative;cursor:pointer;flex-shrink:0;font-size:17px;padding:4px 8px!important}',
    '#tm-bell b{position:absolute;top:-3px;right:-3px;min-width:16px;height:16px;padding:0 4px;border-radius:9px;background:#e5484d;color:#fff;font:800 10px/16px system-ui;text-align:center;display:none;box-shadow:0 0 0 2px #05060a}',
    '#tm-bell.has b{display:block}#tm-bell.ring{animation:tmBell .9s ease}',
    '@keyframes tmBell{0%,100%{transform:rotate(0)}20%{transform:rotate(18deg)}40%{transform:rotate(-14deg)}60%{transform:rotate(9deg)}80%{transform:rotate(-5deg)}}',
    '#tm-notif{position:fixed;z-index:100700;right:max(8px,env(safe-area-inset-right));top:calc(var(--tm-hud-h,54px) + var(--tm-safe-t,0px) + 6px);width:min(380px,calc(100vw - 16px));max-height:calc(var(--cfg-vh,1vh) * 100 - var(--tm-hud-h,54px) - var(--tm-nav-h,64px) - 30px);display:none;flex-direction:column;background:#0b0f16;border:1px solid rgba(255,216,107,.35);border-radius:14px;box-shadow:0 14px 40px rgba(0,0,0,.65);color:#ddd;font:13px system-ui,sans-serif}',
    '#tm-notif.open{display:flex}',
    '#tm-notif .h{display:flex;align-items:center;gap:8px;padding:11px 12px;border-bottom:1px solid rgba(255,255,255,.07)}#tm-notif .h b{flex:1;color:#ffd86b}',
    '#tm-notif .h button{background:none;border:1px solid rgba(255,255,255,.15);color:#ccc;border-radius:7px;padding:4px 8px;font:600 11px system-ui;cursor:pointer}',
    '#tm-notif .l{overflow-y:auto;-webkit-overflow-scrolling:touch}',
    '#tm-notif .i{display:flex;gap:10px;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.05);cursor:pointer}#tm-notif .i:hover{background:rgba(255,255,255,.04)}',
    '#tm-notif .i.u{background:rgba(255,216,107,.06)}#tm-notif .i.u .tt::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;background:#ffd86b;margin-right:6px;vertical-align:1px}',
    '#tm-notif .ic{font-size:20px;line-height:1.1}#tm-notif .tt{color:#f2ead6;font-weight:700;font-size:12.5px}#tm-notif .tx{color:#a9a29a;font-size:12px;margin-top:2px;overflow-wrap:anywhere}#tm-notif .tm{color:#666;font-size:10.5px;margin-top:3px}',
    '#tm-notif .e{padding:22px;color:#777;text-align:center}',
    '.tm-npop{position:fixed;z-index:100990;left:50%;transform:translate(-50%,-140%);top:calc(var(--tm-safe-t,0px) + 8px);width:min(400px,calc(100vw - 16px));display:flex;gap:10px;align-items:flex-start;padding:11px 12px;background:linear-gradient(180deg,#1a1408,#0e0b05);border:1px solid #ffd86b;border-radius:14px;box-shadow:0 12px 34px rgba(0,0,0,.7);color:#eee;font:13px system-ui,sans-serif;transition:transform .35s cubic-bezier(.2,.9,.3,1.2)}',
    '.tm-npop.in{transform:translate(-50%,0)}.tm-npop .ic{font-size:22px}.tm-npop .tt{font-weight:800;color:#ffd86b;font-size:13px}.tm-npop .tx{color:#cfc6b4;font-size:12px;margin-top:2px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical}',
    '#tm-notif .tt,.tm-npop .tt,.tm-npop .tx{overflow-wrap:anywhere;word-break:break-word}',
    '@media (max-width:560px){#tm-notif{left:8px;right:8px;width:auto;max-width:none}.tm-npop{left:8px;right:8px;width:auto;transform:translateY(-140%)}.tm-npop.in{transform:translateY(0)}}',
    '.tm-bell-mini{position:relative;flex:0 0 auto;margin-left:auto;margin-right:8px;min-width:40px;min-height:40px;padding:0 8px;border-radius:10px;border:1px solid rgba(255,216,107,.45);background:rgba(255,216,107,.1);color:#ffd86b;font-size:17px;line-height:1;cursor:pointer}',
    '.tm-bell-mini b{position:absolute;top:-5px;right:-5px;min-width:17px;height:17px;padding:0 4px;border-radius:9px;background:#e5484d;color:#fff;font:800 10px/17px system-ui;text-align:center;display:none;box-shadow:0 0 0 2px #05060a}',
    '.tm-bell-mini.has b{display:block}',
    '.tm-npop .go{margin-top:7px;display:flex;gap:6px}.tm-npop button{background:#ffd86b;color:#1a1408;border:0;border-radius:8px;padding:6px 12px;font:800 12px system-ui;cursor:pointer}.tm-npop button.x{background:none;color:#aaa;border:1px solid #444}',
  ].join('');
  d.head.appendChild(css);

  /* \u2500\u2500 chat rendering \u2500\u2500 */
  function fmtText(text, myName) {
    var t = esc(text);
    return t.replace(/@([^\s@<>&]{1,32})/g, function (all, nm) {
      var mine = myName && (nm.toLowerCase() === myName.toLowerCase() || nm.toLowerCase().indexOf(myName.toLowerCase()) === 0);
      return '<span class="tmc-at' + (mine ? ' me' : '') + '">@' + nm + '</span>';
    });
  }
  var _cache = {};   // msgId \u2192 message (for replies)
  function render(msgEl, msgs, inputId) {
    if (!msgEl) return;
    var p = me(), myId = p && p.userId, myName = p && p.displayName;
    if (!msgs.length) { msgEl.innerHTML = '<div style="color:#666;padding:6px;">No messages yet. Say something!</div>'; return; }
    var atBottom = msgEl.scrollHeight - msgEl.scrollTop <= msgEl.clientHeight + 30;
    msgEl.innerHTML = msgs.map(function (m) {
      var id = m.id || m.ts; _cache[id] = m;
      var ts = m.ts ? new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
      if (m.userId === '__system__') {
        var col = m.kind === 'trade' ? '#7fd8ff' : m.kind === 'update' ? '#c79bff' : '#7cff9b';
        var acts = (m.data && m.data.plotId) ? ' <button class="cfg-btn" style="font-size:10px;padding:2px 7px;margin-left:4px;" onclick="event.stopPropagation();window.cfgGame._openPlotById(\'' + esc(m.data.plotId) + '\')">&#x1F4CD; View</button>' : '';
        return '<div class="tmc-m" data-mid="' + esc(id) + '" style="border-left:3px solid ' + col + ';background:rgba(255,255,255,0.03);"><span style="color:' + col + ';font-size:12px;">' + esc(m.message || '') + '</span>' + acts + '<span class="tmc-t">' + ts + '</span></div>';
      }
      var name = (w.TMTitleChip ? w.TMTitleChip(m.title) : '') + (m.founder ? '<span title="Founder">&#x1F920;</span> ' : '') + (m.member ? '<span title="Member">&#x1F451;</span> ' : '') + esc(m.displayName || 'Miner')
;
      var q = m.replyTo ? '<span class="tmc-q" data-jump="' + esc(m.replyTo.id) + '">\u21aa <b>' + esc(m.replyTo.name) + ':</b> ' + esc(m.replyTo.text) + '</span>' : '';
      var hitsMe = myId && ((m.mentions || []).indexOf(myId) >= 0 || (m.replyTo && m.replyTo.userId === myId));
      var tag = /^\[WTS\]/i.test(m.message) ? '#ffd700' : /^\[WTB\]/i.test(m.message) ? '#32cd32' : /^\[HIRE\]/i.test(m.message) ? '#60c0ff' : /^\[LFG\]/i.test(m.message) ? '#da70d6' : '';
      return '<div class="tmc-m' + (hitsMe ? ' tmc-me-hit' : '') + '" data-mid="' + esc(id) + '" data-uid="' + esc(m.userId) + '" data-name="' + esc(m.displayName || '') + '">'
        + '<span class="tmc-n">' + name + '</span><span class="tmc-t">' + ts + '</span>' + q
        + '<div class="tmc-x"' + (tag ? ' style="color:' + tag + ';font-weight:600"' : '') + '>' + fmtText(m.message || '', myName) + '</div>'
        + (m.userId !== myId ? '<span class="tmc-rb">\u21a9 Reply</span>' : '') + '</div>';
    }).join('');
    if (!msgEl._tmcBound) {
      msgEl._tmcBound = true;
      msgEl.addEventListener('click', function (e) {
        var j = e.target.closest('[data-jump]'); if (j) { e.stopPropagation(); jumpTo(msgEl, j.getAttribute('data-jump')); return; }
        var row = e.target.closest('.tmc-m[data-uid]'); if (!row) return;
        var m = _cache[row.getAttribute('data-mid')]; if (!m) return;
        if (e.target.closest('.tmc-rb')) { startReply(msgEl._tmcInput, m); return; }
        menu(e, m, msgEl._tmcInput);
      });
    }
    msgEl._tmcInput = inputId;
    attachComposer(inputId);
    if (msgEl._tmcPending) { var pid = msgEl._tmcPending; msgEl._tmcPending = null; setTimeout(function () { jumpTo(msgEl, pid); }, 60); }
    else if (atBottom) msgEl.scrollTop = msgEl.scrollHeight;
  }
  function jumpTo(msgEl, mid) {
    var t = msgEl.querySelector('[data-mid="' + (w.CSS && CSS.escape ? CSS.escape(mid) : mid) + '"]');
    if (!t) { toast('That message has scrolled out of the chat.', 'info'); return false; }
    t.scrollIntoView({ block: 'center', behavior: 'smooth' }); t.classList.remove('tmc-flash'); void t.offsetWidth; t.classList.add('tmc-flash');
    return true;
  }
  function menu(e, m, inputId) {
    closeMenus();
    var p = me(); var mine = p && p.userId === m.userId;
    var mm = d.createElement('div'); mm.className = 'tmc-menu';
    mm.innerHTML = (mine ? '' : '<button data-a="reply">\u21a9 Reply to ' + esc(m.displayName || 'them') + '</button><button data-a="mention">\ud83d\udce3 Mention @' + esc(m.displayName || '') + '</button>')
      + (mine || /^npc_/.test(String(m.userId || '')) ? '' : '<button data-a="dm">\u2709\ufe0f Message ' + esc(m.displayName || 'privately') + '</button>')
      + '<button data-a="profile">\ud83d\udc64 View profile</button>' + '<button data-a="copy">\ud83d\udccb Copy text</button>';
    d.body.appendChild(mm);
    var x = Math.min(e.clientX, innerWidth - mm.offsetWidth - 8), y = Math.min(e.clientY, innerHeight - mm.offsetHeight - 8);
    mm.style.left = Math.max(8, x) + 'px'; mm.style.top = Math.max(8, y) + 'px';
    mm.onclick = function (ev) {
      var a = ev.target.getAttribute('data-a'); closeMenus();
      if (a === 'reply') startReply(inputId, m);
      else if (a === 'mention') insertMention(inputId, m.userId, m.displayName);
      else if (a === 'profile') { try { G()._showSocialProfile(m.userId); } catch (_) {} }
      else if (a === 'dm') openDM(m.userId, m.displayName);
      else if (a === 'copy') { try { navigator.clipboard.writeText(m.message || ''); toast('Copied', 'success'); } catch (_) {} }
    };
    setTimeout(function () { d.addEventListener('click', closeMenus, { once: true }); }, 0);
  }
  function closeMenus() { [].slice.call(d.querySelectorAll('.tmc-menu')).forEach(function (n) { n.remove(); }); }

  /* \u2500\u2500 composer: reply bar + @ autocomplete \u2500\u2500 */
  var _state = {};   // inputId \u2192 { replyTo, mentions: {name: userId} }
  function st(id) { return _state[id] || (_state[id] = { replyTo: null, mentions: {} }); }
  function input(id) { return d.getElementById(id); }
  function bar(id) {
    var inp = input(id); if (!inp) return null;
    var b = d.getElementById(id + '-tmcbar');
    if (!b) { b = d.createElement('div'); b.id = id + '-tmcbar'; b.className = 'tmc-bar'; var host = inp.parentNode; host.parentNode.insertBefore(b, host); }
    return b;
  }
  function startReply(id, m) {
    var s = st(id); s.replyTo = m; var b = bar(id); if (!b) return;
    b.innerHTML = '<span>\u21a9 Replying to <b style="color:#ffd86b">' + esc(m.displayName || 'Miner') + '</b>: ' + esc(String(m.message || '').slice(0, 80)) + '</span><button title="Cancel reply">\u2715</button>';
    b.style.display = 'flex'; b.querySelector('button').onclick = function () { cancelReply(id); };
    var inp = input(id); if (inp) inp.focus();
  }
  function cancelReply(id) { st(id).replyTo = null; var b = d.getElementById(id + '-tmcbar'); if (b) b.style.display = 'none'; }
  function insertMention(id, uid, name) {
    var inp = input(id); if (!inp || !name) return;
    st(id).mentions[name] = uid;
    var v = inp.value, pos = inp.selectionStart != null ? inp.selectionStart : v.length, before = v.slice(0, pos).replace(/@[^\s@]*$/, ''), after = v.slice(pos);
    inp.value = before + '@' + name + ' ' + after.replace(/^\s+/, ''); inp.focus();
    var c = (before + '@' + name + ' ').length; try { inp.setSelectionRange(c, c); } catch (_) {}
  }
  var _ac = null, _acTimer = null;
  function closeAc() { if (_ac) { _ac.remove(); _ac = null; } }
  function attachComposer(id) {
    var inp = input(id); if (!inp || inp._tmc) return;
    inp._tmc = true; inp.maxLength = 240;
    inp.setAttribute('placeholder', 'Say something\u2026 type @ to mention a player');
    var onType = function (e) { if (e && e.type === 'keyup' && /^(Arrow|Enter|Tab|Escape)/.test(e.key || '')) return; check(); };
    inp.addEventListener('input', onType); inp.addEventListener('keyup', onType);
    function check() {
      var v = inp.value.slice(0, inp.selectionStart || inp.value.length), m = /(^|\s)@([^\s@]{0,20})$/.exec(v);
      if (!m) { closeAc(); return; }
      clearTimeout(_acTimer); var q = m[2];
      _acTimer = setTimeout(function () { searchPlayers(q).then(function (list) { showAc(inp, id, list); }); }, 160);
    }
    inp.addEventListener('keydown', function (e) {
      if (!_ac) return;
      var items = [].slice.call(_ac.children), i = items.findIndex(function (n) { return n.classList.contains('on'); });
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (i >= 0) items[i].classList.remove('on'); i = (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; items[i].classList.add('on'); }
      else if ((e.key === 'Enter' || e.key === 'Tab') && i >= 0) { e.preventDefault(); e.stopImmediatePropagation(); items[i].click(); }
      else if (e.key === 'Escape') closeAc();
    }, true);
    inp.addEventListener('blur', function () { setTimeout(closeAc, 200); });
  }
  var _plCache = {};
  function searchPlayers(q) {
    var key = (q || '').toLowerCase(); if (_plCache[key]) return Promise.resolve(_plCache[key]);
    if (!api()) return Promise.resolve([]);
    return api().get('/players/directory?kind=all&limit=8' + (q ? '&q=' + encodeURIComponent(q) : '')).then(function (r) {
      var L = (r && r.players || []).map(function (x) { return { userId: x.userId, name: x.name, level: x.level, member: x.member }; });
      var p = me(); L = L.filter(function (x) { return !p || x.userId !== p.userId; });
      _plCache[key] = L; return L;
    }).catch(function () { return []; });
  }
  function showAc(inp, id, list) {
    closeAc(); if (!list.length || d.activeElement !== inp) return;
    _ac = d.createElement('div'); _ac.className = 'tmc-ac';
    _ac.innerHTML = list.map(function (x, i) { return '<div data-u="' + esc(x.userId) + '" data-n="' + esc(x.name) + '"' + (i === 0 ? ' class="on"' : '') + '>\ud83d\udc64 <span style="flex:1">' + esc(x.name) + '</span><small>Lv ' + (x.level || 1) + (x.member ? ' \ud83d\udc51' : '') + '</small></div>'; }).join('');
    d.body.appendChild(_ac);
    var r = inp.getBoundingClientRect(), h = Math.min(220, _ac.offsetHeight);
    _ac.style.left = Math.max(8, Math.min(r.left, innerWidth - _ac.offsetWidth - 8)) + 'px';
    _ac.style.top = (r.top - h - 6 > 8 ? r.top - h - 6 : r.bottom + 6) + 'px';
    _ac.onmousedown = function (e) { e.preventDefault(); };
    _ac.onclick = function (e) { var n = e.target.closest('[data-u]'); if (!n) return; insertMention(id, n.getAttribute('data-u'), n.getAttribute('data-n')); closeAc(); };
  }

  /** Send the composer's message (with its reply / mentions). Resolves when posted. */
  function send(id, room) {
    var p = me(), inp = input(id); if (!p || !inp) return Promise.resolve(false);
    var msg = inp.value.trim(); if (!msg) return Promise.resolve(false);
    var s = st(id), mentions = Object.keys(s.mentions).filter(function (n) { return msg.toLowerCase().indexOf('@' + n.toLowerCase()) >= 0; }).map(function (n) { return s.mentions[n]; });
    var body = { userId: p.userId, room: room || 'global', message: msg };
    if (s.replyTo) body.replyTo = s.replyTo.id || s.replyTo.ts;
    if (mentions.length) body.mentions = mentions;
    inp.disabled = true;
    return api().post('/social/chat', body).then(function () {
      inp.value = ''; inp.disabled = false; s.mentions = {}; cancelReply(id); return true;
    }).catch(function (e) { inp.disabled = false; toast(e.message || 'Chat failed', 'error'); return false; });
  }

  /* \u2500\u2500 notification center \u2500\u2500 */
  var N = { items: [], unread: 0, seen: {}, first: true, timer: null };
  function bell() {
    var b = d.getElementById('tm-bell'); if (b) return b;
    var hud = d.getElementById('cfg-hud'); if (!hud) return null;
    b = d.createElement('div'); b.id = 'tm-bell'; b.className = 'cfg-chip'; b.title = 'Notifications'; b.setAttribute('role', 'button');
    b.innerHTML = '\ud83d\udd14<b>0</b>'; b.onclick = function (e) { e.stopPropagation(); toggle(); };
    hud.appendChild(b);
    return b;
  }
  function panel() {
    var p = d.getElementById('tm-notif'); if (p) return p;
    p = d.createElement('div'); p.id = 'tm-notif';
    p.innerHTML = '<div class="h"><b>\ud83d\udd14 Notifications</b><button data-a="all">Mark all read</button><button data-a="x" aria-label="Close">\u2715</button></div><div class="l"></div>';
    d.body.appendChild(p);
    p.addEventListener('click', function (e) {
      var a = e.target.getAttribute && e.target.getAttribute('data-a');
      if (a === 'x') return toggle(false);
      if (a === 'all') return markRead(null);
      var it = e.target.closest('.i'); if (!it) return;
      var n = N.items.filter(function (x) { return x.id === it.getAttribute('data-id'); })[0]; if (n) openNotif(n);
    });
    d.addEventListener('click', function (e) { if (p.classList.contains('open') && !p.contains(e.target) && !e.target.closest('#tm-bell,.tm-bell-mini')) toggle(false); });
    return p;
  }
  function draw() {
    var b = bell(); if (b) { b.classList.toggle('has', N.unread > 0); b.querySelector('b').textContent = N.unread > 99 ? '99+' : N.unread; }
    miniBells();
    var p = d.getElementById('tm-notif'); if (!p) return;
    var l = p.querySelector('.l');
    l.innerHTML = N.items.length ? N.items.map(function (n) {
      return '<div class="i' + (n.read ? '' : ' u') + '" data-id="' + esc(n.id) + '"><div class="ic">' + esc(n.icon || '\ud83d\udd14') + '</div><div style="flex:1;min-width:0"><div class="tt">' + esc(n.title) + '</div>'
        + (n.text ? '<div class="tx">' + esc(n.text) + '</div>' : '') + '<div class="tm">' + ago(n.ts) + (n.link ? ' \u00b7 tap to open' : '') + '</div></div></div>';
    }).join('') : '<div class="e">Nothing yet \u2014 replies, mentions, trades and sales will show up here.</div>';
  }
  function toggle(on) { var p = panel(); on = on == null ? !p.classList.contains('open') : on; p.classList.toggle('open', on); if (on) { fitView(p, false); draw(); poll(); } }
  /* Phones: keep the panel / pop-up inside the part of the page you can actually see (pinch-zoom, wide pages). */
  function fitView(el, pop) {
    var v = w.visualViewport;
    if (!el || !v || w.innerWidth > 560) { if (el) { el.style.left = ''; el.style.right = ''; el.style.width = ''; } return; }
    el.style.left = Math.round(v.offsetLeft + 8) + 'px'; el.style.right = 'auto'; el.style.width = Math.max(200, Math.round(v.width - 16)) + 'px';
    if (pop) el.style.top = 'calc(' + Math.round(v.offsetTop) + 'px + var(--tm-safe-t,0px) + 8px)';
  }
  if (w.visualViewport) {
    var refit = function () { var p = d.getElementById('tm-notif'); if (p && p.classList.contains('open')) fitView(p, false); d.querySelectorAll('.tm-npop').forEach(function (o) { fitView(o, true); }); };
    w.visualViewport.addEventListener('resize', refit); w.visualViewport.addEventListener('scroll', refit);
  }
  /* The bell also sits in the Profile and Social Hub headers. */
  var MINI_PANELS = ['cfg-profile-panel', 'cfg-social-panel'];
  function miniBells() {
    MINI_PANELS.forEach(function (id) {
      var pnl = d.getElementById(id); if (!pnl) return;
      var hd = pnl.querySelector('.cfg-panel-header'); if (!hd) return;
      var m = hd.querySelector('.tm-bell-mini');
      if (!m) {
        m = d.createElement('button'); m.type = 'button'; m.className = 'tm-bell-mini'; m.title = 'Notifications'; m.setAttribute('aria-label', 'Notifications');
        m.innerHTML = '\ud83d\udd14<b>0</b>'; m.onclick = function (e) { e.stopPropagation(); toggle(); };
        var x = hd.querySelector('.cfg-close-btn'); if (x) hd.insertBefore(m, x); else hd.appendChild(m);
      }
      m.classList.toggle('has', N.unread > 0); m.querySelector('b').textContent = N.unread > 99 ? '99+' : N.unread;
      m.setAttribute('aria-label', N.unread ? 'Notifications, ' + N.unread + ' unread' : 'Notifications');
    });
  }
  function watchPanels() {
    MINI_PANELS.forEach(function (id) {
      var pnl = d.getElementById(id); if (!pnl || pnl._tmBellWatch) return;
      pnl._tmBellWatch = true;
      new MutationObserver(function () { if (!pnl.querySelector('.cfg-panel-header .tm-bell-mini')) miniBells(); }).observe(pnl, { childList: true, subtree: true });
      miniBells();
    });
  }
  function markRead(ids) {
    var p = me(); if (!p || !api()) return;
    N.items.forEach(function (n) { if (!ids || ids.indexOf(n.id) >= 0) n.read = true; });
    N.unread = N.items.filter(function (n) { return !n.read; }).length; draw();
    api().post('/notifications/read', ids ? { userId: p.userId, ids: ids } : { userId: p.userId }).catch(function () {});
  }
  function openNotif(n) {
    markRead([n.id]); toggle(false);
    var L = n.link || {};
    try {
      if (L.type === 'dm' && L.with) openDM(L.with);
      else if (L.type === 'chat' && L.dmWith) { openChatAt(L.msgId); setTimeout(function () { openDM(L.dmWith); }, 400); }
      else if (L.type === 'chat') openChatAt(L.msgId);
      else if (L.type === 'trades') { if (w.TMTrade && w.TMTrade.inbox) w.TMTrade.inbox(); else G()._showPanel('social'); }
      else if (L.type === 'plot' && L.plotId) G()._openPlotById(L.plotId);
      else if (L.type === 'market') G()._showPanel('market');
      else if (L.type === 'contracts' || L.type === 'quests') { if (w.TMQuests) w.TMQuests.open(); else { var sc = d.createElement('script'); sc.src = './tm-quests.js?v=' + (w.CFG_BUILD || Date.now()); sc.onload = function () { w.TMQuests && w.TMQuests.open(); }; d.head.appendChild(sc); } }
      else if (L.type === 'shop') { if (w.TMMarket) w.TMMarket.open('realshop'); setTimeout(function () { if (w.TMShop && L.id) w.TMShop.open(L.id); }, 400); }
      else if (L.type === 'vendors') { if (L.admin) w.open('./admin.html#vendors', '_blank'); else { if (w.TMShop) w.TMShop.view('vme'); if (w.TMMarket) w.TMMarket.open('realshop'); setTimeout(function () { if (w.TMShop) w.TMShop.view('vme'); }, 400); } }
      else if (L.type === 'videos') { if (L.admin) w.open('./admin.html#videos', '_blank'); else if (w.TMVideos) w.TMVideos.open(L.id ? 'community' : 'submit'); }
      else if (L.type === 'integrity') w.open('./admin.html#integrity', '_blank');
      else if (L.type === 'bugs') { if (L.admin) w.open('./admin.html#bugs', '_blank'); else if (w.TMBugs) w.TMBugs.mine(); }
      else if (L.type === 'friends') G()._showPanel('profile');
      else if (L.type === 'profile' && L.userId) G()._showSocialProfile(L.userId);
    } catch (e) { console.warn('[notif]', e); }
  }
  /** Open the Social Hub chat and highlight one message. */
  function openChatAt(mid) {
    try { G()._showPanel('social'); } catch (_) {}
    var tries = 0;
    (function wait() {
      var box = d.getElementById('cfg-social-chat-msgs');
      if (box && box.querySelector('.tmc-m')) { if (!jumpTo(box, mid)) box._tmcPending = mid; box.scrollIntoView({ block: 'nearest' }); return; }
      if (box) box._tmcPending = mid;
      if (++tries < 40) setTimeout(wait, 150);
    })();
  }
  function popup(n) {
    var o = d.createElement('div'); o.className = 'tm-npop';
    o.innerHTML = '<div class="ic">' + esc(n.icon || '\ud83d\udd14') + '</div><div style="flex:1;min-width:0"><div class="tt">' + esc(n.title) + '</div>' + (n.text ? '<div class="tx">' + esc(n.text) + '</div>' : '')
      + '<div class="go">' + (n.link ? '<button data-a="open">Open</button>' : '') + '<button class="x" data-a="x">Dismiss</button></div></div>';
    d.body.appendChild(o); fitView(o, true); requestAnimationFrame(function () { o.classList.add('in'); });
    var kill = function () { o.classList.remove('in'); setTimeout(function () { o.remove(); }, 400); };
    var t = setTimeout(kill, 9000);
    o.onclick = function (e) { var a = e.target.getAttribute('data-a'); if (!a) return; clearTimeout(t); kill(); if (a === 'open') openNotif(n); };
    var b = bell(); if (b) { b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); }
  }
  function poll() {
    var p = me(); if (!p || !p.userId || !api()) return;
    bell();
    if (d.hidden && !N.first) return;   // (2026-10-20) not while the app is in the background
    // after the first load, only ask for what's new since the newest notice we already have
    var newest = (N.items && N.items[0] && N.items[0].ts) || '';
    api().get('/notifications?userId=' + encodeURIComponent(p.userId) + (!N.first && newest ? '&since=' + encodeURIComponent(newest) : '')).then(function (r) {
      if (!r || !r.ok) return;
      var got = r.items || [];
      var fresh = got.filter(function (n) { return !n.read && !N.seen[n.id]; });
      N.items = r.partial ? got.concat((N.items || []).filter(function (x) { return !got.some(function (g) { return g.id === x.id; }); })).slice(0, 50) : got;
      N.unread = r.unread || 0;
      N.items.forEach(function (n) { N.seen[n.id] = 1; });
      draw();
      if (!N.first) fresh.slice(0, 2).reverse().forEach(function (n, i) { setTimeout(function () { popup(n); }, i * 600); });
      else if (fresh.length) { var top = fresh[0]; if (Date.now() - Date.parse(top.ts) < 6 * 3600e3) popup(top); }   // on login: the newest one from the last few hours
      N.first = false;
    }).catch(function () {});
  }
  function start() {
    if (N.timer) return;
    N.timer = setInterval(function () { if (w.TMRT && w.TMRT.ok() && Date.now() - (N.rtAt || 0) < 300000) return; N.rtAt = Date.now(); poll(); }, 60000);   // ⚡ pushed when Realtime is up (5-min safety poll); once a minute otherwise
    if (w.TMRT) { w.TMRT.on('n', function () { N.rtAt = Date.now(); poll(); }); w.TMRT.on('d', function (p) { N.rtAt = Date.now(); dmPushed(p); }); w.TMRT.on('ready', function () { poll(); }); }
    d.addEventListener('visibilitychange', function () { if (!d.hidden) poll(); });
    var tries = 0; (function boot() { watchPanels(); if (me() && d.getElementById('cfg-hud')) { poll(); return; } if (++tries < 120) setTimeout(boot, 1000); })();
    var wt = 0; (function waitPanels() { watchPanels(); if (MINI_PANELS.every(function (id) { return d.getElementById(id); }) || ++wt > 60) return; setTimeout(waitPanels, 1000); })();
  }
  start();


  /* ── ✉️ Direct messages (Ryan 2026-10-13): private one-to-one threads. Admins can start one with anyone (e.g. to help
     an upset player); players can message friends and always reply. Opened from a chat message menu, a notification,
     or window.TMChat.inbox(). ── */
  function isAdminMe() { try { var p = me(); return !!(p && (p.isAdmin || (G()._isAdmin && G()._isAdmin()))); } catch (_) { return false; } }
  var DM = { with: null, timer: null };
  function dmBox() {
    var b = d.getElementById('tm-dm'); if (b) return b;
    b = d.createElement('div'); b.id = 'tm-dm';
    b.style.cssText = 'position:fixed;right:12px;bottom:calc(76px + env(safe-area-inset-bottom));width:min(380px,calc(100vw - 24px));max-height:min(560px,70vh);z-index:100900;display:none;flex-direction:column;background:#0d1220;border:1px solid rgba(255,216,107,.45);border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.6);color:#e8e2d0;font-family:system-ui;overflow:hidden';
    b.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:10px 12px;background:rgba(255,216,107,.08);border-bottom:1px solid rgba(255,216,107,.2)"><b id="tm-dm-title" style="flex:1;font-size:14px">✉️ Messages</b><button id="tm-dm-inbox" title="All conversations" style="background:none;border:0;color:#ffd86b;font-size:16px;cursor:pointer">☰</button><button id="tm-dm-x" style="background:none;border:0;color:#bbb;font-size:18px;cursor:pointer">✕</button></div>'
      + '<div id="tm-dm-body" style="flex:1;overflow:auto;padding:10px 12px;min-height:160px"></div>'
      + '<div id="tm-dm-form" style="display:flex;gap:6px;padding:8px;border-top:1px solid rgba(255,255,255,.08)"><textarea id="tm-dm-in" rows="2" maxlength="1000" placeholder="Write a message…" style="flex:1;resize:none;background:#070a12;color:#eee;border:1px solid #333;border-radius:8px;padding:7px;font:13px system-ui"></textarea><button id="tm-dm-send" style="background:linear-gradient(180deg,#5a4510,#3a2c08);color:#ffe9a8;border:1px solid rgba(255,215,0,.5);border-radius:8px;padding:0 14px;font-weight:800;cursor:pointer">Send</button></div>';
    d.body.appendChild(b);
    b.querySelector('#tm-dm-x').onclick = function () { b.style.display = 'none'; clearInterval(DM.timer); DM.with = null; };
    b.querySelector('#tm-dm-inbox').onclick = function () { inbox(); };
    var send = function () { var t = b.querySelector('#tm-dm-in'), v = t.value.trim(), p = me(); if (!v || !DM.with || !p) return;
      t.disabled = true; api().post('/dm/send', { userId: p.userId, to: DM.with, message: v }).then(function (r) { t.disabled = false; if (r && r.ok) { t.value = ''; loadThread(); } else toast((r && r.error) || 'Message not sent — try again', 'error'); }).catch(function (e) { t.disabled = false; toast((e && e.message) || 'Message not sent — try again', 'error'); }); };
    b.querySelector('#tm-dm-send').onclick = send;
    b.querySelector('#tm-dm-in').onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
    return b;
  }
  /* (Ryan 2026-10-20) opening a conversation loads the last 24 hours; "Load earlier messages" pages back 30 at a time;
     while it's open we only ask for messages newer than the last one we have. */
  function loadThread(mode) {
    var p = me(), b = dmBox(), body = b.querySelector('#tm-dm-body'); if (!p || !DM.with) return;
    var forWith = DM.with, q = '/dm/thread?userId=' + encodeURIComponent(p.userId) + '&with=' + encodeURIComponent(DM.with);
    var have = DM.msgs && DM.msgsWith === DM.with ? DM.msgs : null;
    if (mode === 'older' && have && have.length) q += '&before=' + encodeURIComponent(have[0].ts);
    else if (mode !== 'full' && have && have.length) q += '&since=' + encodeURIComponent(have[have.length - 1].ts);
    api().get(q).then(function (r) {
      if (!r || !r.ok) { body.innerHTML = '<div style="color:#ff9a9a">' + esc((r && r.error) || 'Could not load the conversation') + '</div>'; return; }
      if (DM.with !== forWith) return;
      var cur = (have || []).slice();
      if (mode === 'older' && have) { cur = (r.msgs || []).concat(cur); DM.more = !!r.more; }
      else if (r.partial && have) { if (!(r.msgs || []).length && DM._drawn) { DM.theirRead = r.theirRead; return; } cur = cur.concat(r.msgs || []); }
      else { cur = r.msgs || []; DM.more = !!r.more; }
      DM.msgs = cur; DM.msgsWith = forWith; DM._drawn = true; r.msgs = cur;
      var prevH = body.scrollHeight, prevTop = body.scrollTop;
      b.querySelector('#tm-dm-title').textContent = '✉️ ' + (r.with && r.with.name || 'Messages');
      var atEnd = body.scrollTop + body.clientHeight >= body.scrollHeight - 30;
      var lastMine = -1; r.msgs.forEach(function (m, i) { if (m.from === p.userId) lastMine = i; });
      body.innerHTML = r.msgs.length ? r.msgs.map(function (m, i) { var mine = m.from === p.userId, seen = mine && r.theirRead && r.theirRead >= m.ts;
        return '<div style="display:flex;justify-content:' + (mine ? 'flex-end' : 'flex-start') + ';margin:4px 0"><div style="max-width:82%;padding:7px 10px;border-radius:12px;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere;background:' + (mine ? 'rgba(255,216,107,.16)' : 'rgba(120,160,255,.12)') + '">' + (m.team && !mine ? '<div style="font-size:10px;color:#ffd86b;font-weight:800">🛡️ TerraFormer team</div>' : '') + esc(m.text) + '<div style="font-size:10px;color:#777;margin-top:2px;text-align:right">' + ago(m.ts) + (mine ? (seen ? ' · <span style="color:#7cff9b">✓✓ Read</span>' : ' · <span style="color:#999">✓ Delivered</span>') : '') + '</div></div></div>'; }).join('')
        : '<div style="color:#888;font-size:12px">' + (DM.more ? 'No messages in the last 24 hours.' : 'No messages yet — say hello 👋') + '</div>';
      if (DM.more) { body.insertAdjacentHTML('afterbegin', '<div style="text-align:center;margin:2px 0 8px"><button id="tm-dm-older" style="background:none;border:1px solid rgba(255,216,107,.35);color:#ffd86b;border-radius:8px;padding:4px 10px;font-size:12px;cursor:pointer">⬆ Load earlier messages</button></div>');
        var ob = body.querySelector('#tm-dm-older'); if (ob) ob.onclick = function () { ob.disabled = true; ob.textContent = 'Loading…'; loadThread('older'); }; }
      if (mode === 'older') body.scrollTop = body.scrollHeight - prevH + prevTop;
      else if (atEnd || !DM._scrolled) { body.scrollTop = body.scrollHeight; DM._scrolled = true; }
    }).catch(function () { body.innerHTML = '<div style="color:#ff9a9a">Could not load the conversation — check your connection.</div>'; });
  }
  function openDM(uid, name) {
    if (!uid) return; var b = dmBox(); DM.with = uid; DM._scrolled = false; DM.msgs = null; DM.msgsWith = null; DM.more = false; DM._drawn = false;
    b.style.display = 'flex'; b.querySelector('#tm-dm-form').style.display = 'flex'; b.querySelector('#tm-dm-title').textContent = '✉️ ' + (name || 'Messages');
    b.querySelector('#tm-dm-body').innerHTML = '<div style="color:#888;font-size:12px">Loading…</div>';
    loadThread('full'); clearInterval(DM.timer); DM.timer = setInterval(function () { if (b.style.display !== 'none' && d.visibilityState === 'visible' && !(w.TMRT && w.TMRT.ok() && Date.now() - (DM.rtAt || 0) < 60000)) { DM.rtAt = Date.now(); loadThread(); } }, 10000);   // ⚡ pushed; 10 s only without Realtime
    setTimeout(function () { var t = b.querySelector('#tm-dm-in'); if (t) t.focus(); }, 50);
  }
  function inbox() {
    var p = me(), b = dmBox(); if (!p) return; DM.with = null; clearInterval(DM.timer);
    b.style.display = 'flex'; b.querySelector('#tm-dm-form').style.display = 'none'; b.querySelector('#tm-dm-title').textContent = '✉️ Messages';
    var body = b.querySelector('#tm-dm-body'); body.innerHTML = '<div style="color:#888;font-size:12px">Loading…</div>';
    api().get('/dm/inbox?userId=' + encodeURIComponent(p.userId)).then(function (r) {
      var L = (r && r.threads) || [];
      body.innerHTML = L.length ? L.map(function (t) { return '<div data-w="' + esc(t.with) + '" data-n="' + esc(t.name) + '" style="padding:8px;border-radius:8px;cursor:pointer;border-bottom:1px solid rgba(255,255,255,.06)"><b>' + esc(t.name) + '</b>' + (t.unread ? ' <span style="background:#e0453a;color:#fff;border-radius:9px;padding:0 6px;font-size:11px">' + t.unread + '</span>' : '') + '<div style="color:#999;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (t.lastFrom === 'me' ? 'You: ' : '') + esc(t.last) + '</div></div>'; }).join('')
        : '<div style="color:#888;font-size:12px">No conversations yet. Tap a player\'s message in chat → ✉️ Message.</div>';
      body.onclick = function (e) { var x = e.target.closest('[data-w]'); if (x) openDM(x.getAttribute('data-w'), x.getAttribute('data-n')); };
    }).catch(function () { body.innerHTML = '<div style="color:#ff9a9a">Could not load messages.</div>'; });
  }
  function unreadDM() { var p = me(); if (!p || !p.userId || !api()) return;
    api().get('/dm/inbox?userId=' + encodeURIComponent(p.userId) + '&count=1').then(function (r) { var n = (r && r.unread) || 0;
      d.querySelectorAll('.tm-dm-unread').forEach(function (e) { e.textContent = n; e.style.display = n ? 'inline-block' : 'none'; }); }).catch(function () {}); }
  /** ⚡ a pushed "new direct message": refresh the open conversation (or the inbox) and the unread badge */
  function dmPushed(p) { var b = d.getElementById('tm-dm'); DM.rtAt = Date.now(); if (b && b.style.display !== 'none') { if (DM.with && (!p.f || p.f === DM.with)) loadThread(); else if (!DM.with) inbox(); } unreadDM(); }
  setInterval(function () { var p = me(); if (!p || !p.userId || !api() || d.visibilityState !== 'visible') return; if (w.TMRT && w.TMRT.ok()) return;
    api().get('/dm/inbox?userId=' + encodeURIComponent(p.userId) + '&count=1').then(function (r) { var n = (r && r.unread) || 0;
      d.querySelectorAll('.tm-dm-unread').forEach(function (e) { e.textContent = n; e.style.display = n ? 'inline-block' : 'none'; }); }).catch(function () {}); }, 60000);
  w.TMChat = { openDM: openDM, inbox: inbox, render: render, send: send, attachComposer: attachComposer, startReply: startReply, openChatAt: openChatAt, poll: poll, notify: popup };
  // 📜 ./index.html#quests (from Admin → Daily reports) opens the Quests board once the game has loaded
  // …but only once you are signed in and past the login screen, and only once (the #quests is cleared so reloads don't reopen it)
  if (/#quests\b/.test(location.hash)) (function waitIn(n) { var p = me(), lo = d.getElementById('cfg-login-overlay'), out = !p || !p.userId || (lo && getComputedStyle(lo).display !== 'none' && lo.offsetParent !== null);
    if (out) { if (n < 600) setTimeout(function () { waitIn(n + 1); }, 1000); return; }
    try { history.replaceState(null, '', location.pathname + location.search); } catch (_) {}
    setTimeout(function () { if (w.TMQuests) return w.TMQuests.open(); var sc = d.createElement('script'); sc.src = './tm-quests.js?v=' + (w.CFG_BUILD || Date.now()); sc.onload = function () { w.TMQuests && w.TMQuests.open(); }; d.head.appendChild(sc); }, 800); })(0);
})(window);
