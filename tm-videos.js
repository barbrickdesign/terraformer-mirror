/* 🎬 Video Tutorials — official TerraFormer guides + videos made by players (YouTube).
   Players can submit their own YouTube video; an admin approves it before it shows here.
   TMVideos.open([tab])   tab: 'official' | 'community' | 'submit'
   Server: GET /videos, POST /videos/submit (game-api videos.js). Embeds use youtube-nocookie.com. */
(function (w, d) {
  'use strict';
  var box = null, data = null, tab = 'official';
  function G() { return w.cfgGame || null; }
  function api() { return G() && G()._api; }
  function me() { var g = G(); return g && g.getPlayer ? g.getPlayer() : null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function okId(id) { return /^[A-Za-z0-9_-]{11}$/.test(String(id || '')); }
  function toast(m, k) { var g = G(); if (g && g._toast) g._toast(m, k || 'info'); }

  function css() {
    if (d.getElementById('tmv-css')) return;
    var s = d.createElement('style'); s.id = 'tmv-css';
    s.textContent = ''
      + '#tmv{position:fixed;inset:0;z-index:100500;background:rgba(3,6,14,.78);display:flex;align-items:center;justify-content:center;padding:max(10px,env(safe-area-inset-top)) 10px max(10px,env(safe-area-inset-bottom))}'
      + '#tmv .w{width:min(980px,100%);max-height:calc(var(--cfg-vh,1vh) * 100 - 20px);display:flex;flex-direction:column;background:linear-gradient(170deg,#0e1424,#070b15);border:1px solid rgba(255,216,107,.45);border-radius:16px;box-shadow:0 20px 70px rgba(0,0,0,.6);color:#e8ecf6;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;overflow:hidden}'
      + '#tmv .hd{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,.08);flex:0 0 auto}'
      + '#tmv .hd b{font-size:17px;color:#ffd86b;flex:1;min-width:0}'
      + '#tmv .x{flex:0 0 auto;width:36px;height:36px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.06);color:#fff;font-size:17px;cursor:pointer}'
      + '#tmv .tabs{display:flex;gap:6px;padding:10px 14px 0;flex-wrap:wrap;flex:0 0 auto}'
      + '#tmv .tabs button{padding:8px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#cfd6e6;font-weight:700;font-size:13px;cursor:pointer}'
      + '#tmv .tabs button.on{background:rgba(255,216,107,.16);border-color:rgba(255,216,107,.6);color:#ffe9a8}'
      + '#tmv .bd{padding:12px 14px 16px;overflow:auto;-webkit-overflow-scrolling:touch;flex:1 1 auto}'
      + '#tmv .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px}'
      + '#tmv .card{border-radius:12px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);overflow:hidden;display:flex;flex-direction:column}'
      + '#tmv .th{position:relative;aspect-ratio:16/9;background:#000 center/cover no-repeat;cursor:pointer;border:0;padding:0;width:100%;display:block}'
      + '#tmv .th .pl{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:62px;height:44px;border-radius:12px;background:rgba(220,30,30,.92);display:flex;align-items:center;justify-content:center;box-shadow:0 4px 18px rgba(0,0,0,.5)}'
      + '#tmv .th .pl:after{content:"";border-left:18px solid #fff;border-top:11px solid transparent;border-bottom:11px solid transparent;margin-left:4px}'
      + '#tmv .soon{aspect-ratio:16/9;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;background:radial-gradient(ellipse at center,#1a2440,#080c18);color:#9aa6c2;font-size:13px}'
      + '#tmv .soon img{width:58px;height:58px;border-radius:50%;opacity:.85}'
      + '#tmv .meta{padding:10px 11px 12px}'
      + '#tmv .meta .t{font-weight:800;font-size:14px;line-height:1.3;color:#fff}'
      + '#tmv .meta .s{font-size:12px;color:#9aa6c2;margin-top:4px;line-height:1.4}'
      + '#tmv .meta .k{display:inline-block;font-size:10.5px;letter-spacing:.6px;text-transform:uppercase;color:#ffd86b;font-weight:800;margin-bottom:4px}'
      + '#tmv iframe{width:100%;aspect-ratio:16/9;border:0;display:block;background:#000}'
      + '#tmv .note{font-size:12.5px;color:#aab3c8;line-height:1.5;margin:0 0 12px}'
      + '#tmv label{display:block;font-size:12px;color:#cfd6e6;margin:10px 0 4px;font-weight:700}'
      + '#tmv input,#tmv textarea{width:100%;box-sizing:border-box;padding:10px 11px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(0,0,0,.35);color:#fff;font:14px system-ui}'
      + '#tmv textarea{min-height:70px;resize:vertical}'
      + '#tmv .go{margin-top:12px;width:100%;padding:12px;border-radius:11px;border:0;background:linear-gradient(90deg,#ffd86b,#f0a020);color:#1a1200;font-weight:900;font-size:15px;cursor:pointer}'
      + '#tmv .go:disabled{opacity:.6}'
      + '#tmv .mine{margin-top:16px}#tmv .row{display:flex;gap:10px;align-items:center;padding:8px 0;border-top:1px solid rgba(255,255,255,.07);font-size:13px}'
      + '#tmv .row img{width:96px;aspect-ratio:16/9;border-radius:6px;object-fit:cover;flex:0 0 auto}'
      + '#tmv .pill{font-size:11px;font-weight:800;padding:2px 8px;border-radius:20px;white-space:nowrap}'
      + '#tmv .p-pending{background:rgba(255,200,60,.16);color:#ffd86b}#tmv .p-approved{background:rgba(124,255,155,.16);color:#7cff9b}#tmv .p-rejected{background:rgba(255,90,90,.16);color:#ff8f8f}'
      + '#tmv .empty{color:#8a93a8;text-align:center;padding:30px 10px;font-size:13px}'
      + '@media (max-width:560px){#tmv{padding:0}#tmv .w{border-radius:0;max-height:none;height:calc(var(--cfg-vh,1vh) * 100);padding-top:env(safe-area-inset-top)}#tmv .grid{grid-template-columns:1fr}}';
    d.head.appendChild(s);
  }

  function close() { if (box) { box.remove(); box = null; } }
  function load() {
    var a = api(); if (!a) return Promise.reject(new Error('Game is still loading'));
    var p = me();
    return a.get('/videos' + (p && p.userId ? '?userId=' + encodeURIComponent(p.userId) : '')).then(function (r) { data = r || {}; return data; });
  }
  function thumb(id) { return 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'; }
  function card(v, kicker, by) {
    var media = okId(v.yt)
      ? '<button class="th" type="button" data-play="' + esc(v.yt) + '" style="background-image:url(' + thumb(v.yt) + ')" aria-label="Play ' + esc(v.title) + '"><span class="pl"></span></button>'
      : '<div class="soon"><img src="images/brand/icon-192.png" alt=""><span>Coming soon</span></div>';
    return '<div class="card">' + media + '<div class="meta">' + (kicker ? '<span class="k">' + esc(kicker) + '</span>' : '')
      + '<div class="t">' + esc(v.title) + '</div>' + (by ? '<div class="s">by <b>' + esc(by) + '</b></div>' : '') + (v.desc ? '<div class="s">' + esc(v.desc) + '</div>' : '') + '</div></div>';
  }
  function render() {
    if (!box) return;
    box.querySelectorAll('.tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === tab); });
    var bd = box.querySelector('.bd'), h = '';
    if (!data) { bd.innerHTML = '<div class="empty">Loading videos…</div>'; return; }
    if (tab === 'official') {
      h = '<p class="note">Step-by-step guides from the TerraFormer team: how to start, how the money-making strategies work (with the real math), Energy and cash-outs, and the advanced game.</p>'
        + '<div class="grid">' + (data.official || []).map(function (v) { return card(v, v.cat || 'Official guide', 'TerraFormer.Online'); }).join('') + '</div>';
    } else if (tab === 'community') {
      var c = data.community || [];
      h = '<p class="note">Guides, tips and highlights made by TerraFormer players. Made one yourself? <a href="#" data-tab-go="submit" style="color:#ffd86b">Submit your video</a>.</p>'
        + (c.length ? '<div class="grid">' + c.map(function (v) { return card(v, 'From a player', v.by); }).join('') + '</div>' : '<div class="empty">No player videos yet — be the first! 🎥</div>');
    } else {
      var p = me();
      h = '<p class="note">Made a TerraFormer video on YouTube? Share it here. The team reviews every video before it appears for everyone.<br>'
        + '✅ About TerraFormer · your own video · public or unlisted on YouTube<br>🚫 No referral spam, no promises of earnings, nothing offensive</p>';
      if (!p) h += '<div class="empty">Sign in to submit a video.</div>';
      else {
        h += '<label for="tmv-url">YouTube link</label><input id="tmv-url" type="url" inputmode="url" placeholder="https://youtu.be/… or https://www.youtube.com/watch?v=…" maxlength="200">'
          + '<label for="tmv-title">Title</label><input id="tmv-title" type="text" maxlength="90" placeholder="e.g. My 10-plot sluice setup">'
          + '<label for="tmv-desc">What will players learn? (optional)</label><textarea id="tmv-desc" maxlength="300" placeholder="A sentence or two"></textarea>'
          + '<button class="go" type="button" id="tmv-send">🎬 Submit for review</button>';
        var mine = data.mine || [];
        if (mine.length) h += '<div class="mine"><div style="font-weight:800;color:#ffd86b;font-size:13px;margin-bottom:4px">Your submissions</div>' + mine.map(function (v) {
          return '<div class="row">' + (okId(v.yt) ? '<img src="' + thumb(v.yt) + '" alt="">' : '') + '<div style="flex:1;min-width:0"><div style="font-weight:700;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(v.title) + '</div>'
            + (v.note ? '<div style="font-size:11.5px;color:#9aa6c2">' + esc(v.note) + '</div>' : '') + '</div><span class="pill p-' + esc(v.status) + '">' + ({ pending: '⏳ In review', approved: '✅ Live', rejected: '✖ Not approved' }[v.status] || esc(v.status)) + '</span></div>';
        }).join('') + '</div>';
      }
    }
    bd.innerHTML = h;
    bd.querySelectorAll('[data-play]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-play'); if (!okId(id)) return;
        var f = d.createElement('iframe');
        f.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&modestbranding=1&playsinline=1';
        f.title = 'YouTube video'; f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen'); f.setAttribute('allowfullscreen', '');
        f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        b.replaceWith(f);
      };
    });
    var go = bd.querySelector('[data-tab-go]'); if (go) go.onclick = function (e) { e.preventDefault(); tab = 'submit'; render(); };
    var send = bd.querySelector('#tmv-send');
    if (send) send.onclick = function () {
      var p = me(), a = api(); if (!p || !a) return;
      var url = (d.getElementById('tmv-url').value || '').trim(), title = (d.getElementById('tmv-title').value || '').trim(), desc = (d.getElementById('tmv-desc').value || '').trim();
      if (!url || !title) { toast('Add the YouTube link and a title.', 'error'); return; }
      send.disabled = true; send.textContent = 'Sending…';
      a.post('/videos/submit', { userId: p.userId, url: url, title: title, desc: desc }).then(function (r) {
        if (!r || !r.ok) throw new Error((r && r.error) || 'Could not submit');
        toast('🎬 Thanks! Your video was sent for review — you\'ll get a notification when it\'s live.', 'success');
        return load().then(render);
      }).catch(function (e) { toast(e.message || 'Could not submit', 'error'); send.disabled = false; send.textContent = '🎬 Submit for review'; });
    };
  }

  function open(t) {
    css(); close();
    if (t) tab = t;
    box = d.createElement('div'); box.id = 'tmv';
    box.innerHTML = '<div class="w" role="dialog" aria-modal="true" aria-label="Video tutorials"><div class="hd"><b>🎬 Video Tutorials</b><button class="x" type="button" aria-label="Close">✕</button></div>'
      + '<div class="tabs"><button type="button" data-tab="official">⭐ Official guides</button><button type="button" data-tab="community">🎥 From players</button><button type="button" data-tab="submit">➕ Submit yours</button></div>'
      + '<div class="bd"></div></div>';
    box.addEventListener('click', function (e) { if (e.target === box) close(); });
    box.querySelector('.x').onclick = close;
    box.querySelectorAll('.tabs button').forEach(function (b) { b.onclick = function () { tab = b.getAttribute('data-tab'); render(); }; });
    d.body.appendChild(box);
    if (!open._esc) { open._esc = true; d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box) close(); }); }
    render();
    load().then(render).catch(function () { var bd = box && box.querySelector('.bd'); if (bd) bd.innerHTML = '<div class="empty">Couldn\'t load videos — check your connection and try again.</div>'; });
  }

  w.TMVideos = { open: open, close: close };
})(window, document);
