/* ─────────────────────────────────────────────────────────────────────────────
   TerraMine admin — Site Users, Energy withdrawals queue and treasury status.
   Same idea as the X3S.tech operator dashboard: every row comes from the
   server (tm-wallet function, admin-only actions checked against the signed-in
   admin's email), and every money action is verified on chain.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  var cfg = w.RUNTIME_CONFIG || {};
  var FN = (cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/tm-wallet';
  var COIN = '<img src="images/brand/energy-coin-32.webp" alt="Energy" style="width:14px;height:14px;vertical-align:-2px">';
  function $(id) { return d.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n) { return (Number(n) || 0).toLocaleString(undefined, { maximumFractionDigits: 2 }); }
  function when(s) { if (!s) return '—'; try { return new Date(s).toLocaleString(); } catch (_) { return s; } }
  function short(a) { return a ? a.slice(0, 4) + '…' + a.slice(-4) : ''; }
  async function call(action, body) {
    var sb = w.adminSb;
    var r0 = sb ? await sb.auth.getSession() : null;
    var tok = r0 && r0.data && r0.data.session && r0.data.session.access_token;
    if (!tok) throw new Error('Sign in again.');
    var r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + tok },
      body: JSON.stringify(Object.assign({ action: action }, body || {})) });
    var j = await r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; });
    if (!j.ok && !j.pending) throw new Error(j.error || 'failed');
    return j;
  }
  function toast(m, t) { try { w.toast ? w.toast(m, t) : alert(m); } catch (_) {} }

  /* ── inject tabs ─────────────────────────────────────────────────────── */
  function inject() {
    var tabs = d.querySelector('.adm-tabs'); if (!tabs || $('tab-tmusers')) return;
    // Old Railway-ledger tabs are replaced by the Energy versions below.
    ['withdrawals', 'wallet'].forEach(function (k) { var b = tabs.querySelector('[data-tab="' + k + '"]'); if (b) b.style.display = 'none'; });
    var overview = tabs.querySelector('[data-tab="overview"]');
    var bUsers = d.createElement('button'); bUsers.className = 'adm-tab'; bUsers.dataset.tab = 'tmusers'; bUsers.textContent = '👤 Site Users';
    var bTm = d.createElement('button'); bTm.className = 'adm-tab'; bTm.dataset.tab = 'tmtreasury'; bTm.innerHTML = COIN + ' Energy Treasury & Withdrawals';
    overview.after(bUsers); bUsers.after(bTm);
    var host = $('tab-overview').parentNode;
    var u = d.createElement('div'); u.id = 'tab-tmusers'; u.className = 'adm-tab-body';
    u.innerHTML =
      '<div class="adm-card"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
      '<input class="adm-input" id="tmu-q" placeholder="Search email, name, wallet…" style="max-width:320px;margin:0">' +
      '<button class="adm-btn small" id="tmu-refresh">↻ Refresh</button><span id="tmu-count" style="color:#888;font-size:12px"></span></div></div>' +
      '<div style="overflow-x:auto"><table><thead><tr><th>User</th><th>Joined / last seen</th><th>Energy</th><th>Gold</th><th>Lv</th><th>Plots</th><th>Membership</th><th>Wallets</th></tr></thead>' +
      '<tbody id="tmu-body"><tr><td colspan="8" style="color:#888;padding:16px;text-align:center">Loading…</td></tr></tbody></table></div>';
    var t = d.createElement('div'); t.id = 'tab-tmtreasury'; t.className = 'adm-tab-body';
    t.innerHTML =
      '<div class="adm-card" id="tmt-status">Loading treasury…</div>' +
      '<div class="adm-card" id="tmt-cashout">Loading cash-out rules…</div>' +
      '<div class="adm-card"><h3>Withdrawal requests</h3><div style="overflow-x:auto"><table><thead><tr><th>Player</th><th>Amount</th><th>To wallet</th><th>Status</th><th>Requested</th><th>Actions</th></tr></thead>' +
      '<tbody id="tmt-body"><tr><td colspan="6" style="color:#888;padding:16px;text-align:center">Loading…</td></tr></tbody></table></div>' +
      '<div style="color:#888;font-size:11px;margin-top:8px">Send automatically uses the payout hot wallet (TM_PAYOUT_KEY). Or send by hand from Phantom and use <b>Mark paid</b> with the transaction signature — it is checked on chain before the request closes. <b>Reject</b> refunds the player.</div></div>';
    host.insertBefore(u, $('tab-players')); host.insertBefore(t, $('tab-players'));
    [bUsers, bTm].forEach(function (b) {
      b.addEventListener('click', function () {
        d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); });
        d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active'); $('tab-' + b.dataset.tab).classList.add('active');
        if (b.dataset.tab === 'tmusers') loadUsers(); else loadTreasury();
      });
    });
    $('tmu-refresh').onclick = loadUsers;
    $('tmu-q').oninput = renderUsers;
    injectDevCosts(tabs, host); injectBuybacks(tabs, host); injectRoyalties(tabs, host);
    injectGemBotOrders(tabs, host);
    injectGemBotEditor(tabs, host);
    injectVideos(tabs, host);
  }
  /* ── 🎬 Video tutorials: official guide links + review players' YouTube submissions ── */
  function injectVideos(tabs, host) {
    if ($('tab-videos')) return;
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'videos'; b.textContent = '🎬 Videos';
    (tabs.querySelector('[data-tab="tmusers"]') || tabs.lastChild).after(b);
    var t = d.createElement('div'); t.id = 'tab-videos'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><h3>⏳ Player submissions</h3><div style="color:#888;font-size:12px;margin-bottom:8px">Players submit YouTube videos from More → Video Tutorials → Submit yours. Approve good ones to show them to everyone; the player gets a notification either way.</div>'
      + '<div style="margin-bottom:8px"><label style="font-size:12px"><input type="checkbox" id="vid-all"> show reviewed too</label> <button class="adm-btn small" id="vid-ref">↻ Refresh</button></div><div id="vid-subs">Loading…</div></div>'
      + '<div class="adm-card"><h3>⭐ Official guides</h3><div style="color:#888;font-size:12px;margin-bottom:8px">Upload the official videos to YouTube, then paste each link here. Guides without a link show as “Coming soon”.</div><div id="vid-off"></div>'
      + '<div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap"><input class="adm-input" id="vid-new-title" placeholder="New guide title" style="flex:1;min-width:200px;margin:0"><input class="adm-input" id="vid-new-url" placeholder="YouTube link" style="flex:1;min-width:200px;margin:0"><button class="adm-btn small" id="vid-new-add">➕ Add guide</button></div></div>';
    host.insertBefore(t, $('tab-players'));
    function show() { d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); }); d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active'); t.classList.add('active'); loadVideos(); }
    b.addEventListener('click', show);
    $('vid-ref').onclick = loadVideos; $('vid-all').onchange = loadVideos;
    $('vid-new-add').onclick = async function () { try { await ga('POST', '/admin/videos/official', { title: $('vid-new-title').value, url: $('vid-new-url').value }); $('vid-new-title').value = ''; $('vid-new-url').value = ''; toast('Added', 'ok'); loadVideos(); } catch (e) { alert(e.message); } };
    if (/#videos\b/.test(location.hash)) setTimeout(show, 600);
  }
  async function loadVideos() {
    var box = $('vid-subs'), off = $('vid-off'); if (!box) return;
    try {
      var r = await ga('GET', '/admin/videos'), all = $('vid-all').checked;
      var subs = (r.subs || []).filter(function (s) { return all || s.status === 'pending'; });
      var th = function (id) { return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? '<a href="https://www.youtube.com/watch?v=' + esc(id) + '" target="_blank" rel="noopener noreferrer"><img src="https://i.ytimg.com/vi/' + esc(id) + '/mqdefault.jpg" alt="" style="width:160px;border-radius:6px;display:block"></a>' : '—'; };
      box.innerHTML = subs.length ? '<div style="overflow-x:auto"><table><thead><tr><th>Video</th><th>Title / description</th><th>Player</th><th>Sent</th><th>Status</th><th>Actions</th></tr></thead><tbody>' + subs.map(function (s) {
        return '<tr><td>' + th(s.yt) + '</td><td><b>' + esc(s.title) + '</b><br><span style="color:#999;font-size:12px">' + esc(s.desc || '') + '</span></td><td>' + esc(s.byName) + '<br><span style="color:#777;font-size:11px">' + esc(s.by) + '</span></td><td>' + esc(when(s.ts)) + '</td><td>' + esc(s.status) + (s.note ? '<br><span style="color:#999;font-size:11px">' + esc(s.note) + '</span>' : '') + '</td>'
          + '<td style="white-space:nowrap"><button class="adm-btn small" data-vact="approve" data-vid="' + esc(s.id) + '">✅ Approve</button> <button class="adm-btn small" data-vact="reject" data-vid="' + esc(s.id) + '">✖ Reject</button> <button class="adm-btn small" data-vact="remove" data-vid="' + esc(s.id) + '">🗑</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div style="color:#888">Nothing waiting for review. 🎉</div>';
      box.querySelectorAll('[data-vact]').forEach(function (x) {
        x.onclick = async function () {
          var act = x.getAttribute('data-vact'), note = '';
          if (act === 'reject') { note = prompt('Reason (the player sees this, optional):', 'Not about TerraFormer / low quality'); if (note === null) return; }
          if (act === 'remove' && !confirm('Remove this submission completely?')) return;
          try { await ga('POST', '/admin/videos/review', { id: x.getAttribute('data-vid'), action: act, note: note }); toast('Saved', 'ok'); loadVideos(); } catch (e) { alert(e.message); }
        };
      });
      off.innerHTML = '<div style="overflow-x:auto"><table><thead><tr><th>#</th><th>Guide</th><th>YouTube link</th><th></th></tr></thead><tbody>' + (r.official || []).slice().sort(function (a, b2) { return (a.order || 99) - (b2.order || 99); }).map(function (o) {
        return '<tr><td><input data-oord="' + esc(o.id) + '" value="' + esc(o.order || '') + '" style="width:40px"></td><td><input data-otitle="' + esc(o.id) + '" value="' + esc(o.title) + '" style="width:100%;min-width:220px"><br><span style="color:#888;font-size:11px">' + esc(o.cat || '') + '</span></td>'
          + '<td><input data-ourl="' + esc(o.id) + '" value="' + (o.yt ? 'https://youtu.be/' + esc(o.yt) : '') + '" placeholder="https://youtu.be/…" style="min-width:230px"></td><td style="white-space:nowrap"><button class="adm-btn small" data-osave="' + esc(o.id) + '">💾 Save</button> <button class="adm-btn small" data-odel="' + esc(o.id) + '">🗑</button></td></tr>';
      }).join('') + '</tbody></table></div>';
      off.querySelectorAll('[data-osave]').forEach(function (x) {
        x.onclick = async function () { var id = x.getAttribute('data-osave'), q = function (k) { return off.querySelector('[data-' + k + '="' + id + '"]').value; };
          try { await ga('POST', '/admin/videos/official', { id: id, title: q('otitle'), url: q('ourl'), order: q('oord') }); toast('Saved', 'ok'); loadVideos(); } catch (e) { alert(e.message); } };
      });
      off.querySelectorAll('[data-odel]').forEach(function (x) { x.onclick = async function () { if (!confirm('Remove this official guide?')) return; try { await ga('POST', '/admin/videos/official', { op: 'remove', id: x.getAttribute('data-odel') }); loadVideos(); } catch (e) { alert(e.message); } }; });
    } catch (e) { box.innerHTML = '<div style="color:#f99">' + esc(e.message) + '</div>'; }
  }
  /* ── 🛠️ Gem Bot editor: arrange the game's 3D Gem Bot by hand (gembot-editor.js, loaded on first open) ── */
  function injectGemBotEditor(tabs, host) {
    if ($('tab-gbedit')) return;
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'gbedit'; b.textContent = '🛠️ Gem Bot editor';
    var after = tabs.querySelector('[data-tab="gborders"]') || tabs.lastChild; after.after(b);
    var t = d.createElement('div'); t.id = 'tab-gbedit'; t.className = 'adm-tab-body'; t.innerHTML = '<div class="adm-card">Loading the editor…</div>';
    host.insertBefore(t, $('tab-players'));
    var mounted = false;
    b.addEventListener('click', function () {
      d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); }); d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); });
      b.classList.add('active'); t.classList.add('active');
      if (mounted) return; mounted = true;
      var go = function () { w.TMGemBotEditor.mount(t, { ga: ga }); };
      if (w.TMGemBotEditor) return go();
      var s = d.createElement('script'); s.src = './gembot-editor.js?v=' + (w.__TM_BUILD || Date.now()); s.onload = go; s.onerror = function () { t.innerHTML = '<div class="adm-card" style="color:#f99">Could not load the Gem Bot editor.</div>'; }; d.head.appendChild(s);
    });
  }
  function injectGemBotOrders(tabs, host) {
    if ($('tab-gborders')) return;
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'gborders'; b.textContent = '🤖 Gem Bot orders';
    (tabs.querySelector('[data-tab="devcosts"]') || tabs.lastChild).after(b);
    var t = d.createElement('div'); t.id = 'tab-gborders'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><h3>🤖 Gem Bot Mini orders</h3><div style="color:#888;font-size:12px">Placed and paid in the game (Gem Bot → Buy a Gem Bot Mini — PayPal or Energy). You get an email when one is paid; contact the buyer with a build timeframe. Quote shipping when the machine is ready and tick it paid before it ships.</div><div id="gbo-head" style="margin:6px 0;font-size:13px"></div><div style="overflow-x:auto"><table><thead><tr><th>When</th><th>Order</th><th>Buyer</th><th>Contact</th><th>Ship to</th><th>Option / notes</th><th>Payment</th><th>Status / shipping</th></tr></thead><tbody id="gbo-body"></tbody></table></div></div>';
    host.insertBefore(t, $('tab-players'));
    b.addEventListener('click', function () {
      d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); }); d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); });
      b.classList.add('active'); t.classList.add('active'); loadOrders();
    });
  }
  async function loadOrders() {
    try {
      var r = await ga('GET', '/admin/gembot/orders'), sts = r.statuses || ['awaiting_payment', 'paid', 'building', 'ready', 'shipped', 'delivered', 'cancelled'];
      var head = $('gbo-head'); if (head) head.innerHTML = '⏱️ Lead time for a new order: <b>' + r.leadMonths + ' months</b> · ' + r.inQueue + ' machine(s) in the build queue (3 months + 1 per queued machine; marking machines shipped/delivered lowers it).';
      $('gbo-body').innerHTML = (r.orders || []).map(function (o) {
        var pay = o.payment ? '<b style="color:#7cff9b">PAID</b> $' + esc(o.payment.usd) + ' · ' + esc(o.payment.method) + (o.payment.tokens ? ' (' + esc(o.payment.tokens) + ' Energy)' : '') + '<br><span style="color:#888">' + esc(when(o.payment.at)) + ' · ' + esc(String(o.payment.ref || '').slice(0, 18)) + '</span>' : '<b style="color:#ffb020">UNPAID</b><br><button data-gbpaid="' + esc(o.id) + '" style="font-size:11px">Mark paid (other)</button>';
        var mail = o.notified ? (o.notified.ok ? '<span style="color:#7cff9b">emailed ✓</span>' : '<span style="color:#f99">email failed</span>') : '';
        return '<tr><td>' + esc(when(o.at)) + '</td><td>' + esc(o.id) + '<br><span style="color:#888">' + esc(o.model) + (o.leadMonths ? ' · ~' + o.leadMonths + ' mo' : '') + '</span></td><td>' + esc(o.name) + '<br><span style="color:#888">' + esc(o.account) + '</span></td><td>' + esc(o.email) + '<br>' + esc(o.phone) + '</td><td>' + esc(o.address) + '<br>' + esc(o.country) + '</td><td>' + esc(o.options) + '<br><span style="color:#888">' + esc(o.notes) + '</span></td>'
          + '<td>' + pay + '<br>' + mail + '</td><td><select data-gbo="' + esc(o.id) + '">' + sts.map(function (st) { return '<option' + (st === o.status ? ' selected' : '') + '>' + st + '</option>'; }).join('') + '</select>'
          + '<div style="margin-top:4px;font-size:11px">Ship $<input data-gbship="' + esc(o.id) + '" value="' + esc(o.shippingUsd || '') + '" style="width:60px"> <label><input type="checkbox" data-gbsp="' + esc(o.id) + '"' + (o.shippingPaid ? ' checked' : '') + '> paid</label></div></td></tr>'; }).join('') || '<tr><td colspan="8" style="color:#888">No orders yet.</td></tr>';
      var save = async function (body) { try { await ga('POST', '/admin/gembot/config', body); toast('Saved', 'ok'); loadOrders(); } catch (e) { alert(e.message); } };
      d.querySelectorAll('[data-gbo]').forEach(function (x) { x.onchange = function () { save({ orderId: x.getAttribute('data-gbo'), status: x.value }); }; });
      d.querySelectorAll('[data-gbpaid]').forEach(function (x) { x.onclick = function () { var m = prompt('Paid how? (e.g. cash, bank transfer, crypto)', 'bank transfer'); if (m) save({ orderId: x.getAttribute('data-gbpaid'), markPaid: m }); }; });
      d.querySelectorAll('[data-gbship]').forEach(function (x) { x.onchange = function () { save({ orderId: x.getAttribute('data-gbship'), shippingUsd: x.value }); }; });
      d.querySelectorAll('[data-gbsp]').forEach(function (x) { x.onchange = function () { save({ orderId: x.getAttribute('data-gbsp'), shippingPaid: x.checked }); }; });
    } catch (e) { $('gbo-body').innerHTML = '<tr><td colspan="8" style="color:#f99">' + esc(e.message) + '</td></tr>'; }
  }


  /* ── 🛠️ Dev Costs: admin-only editor for the public "what it took to build the game" log ── */
  var GA = (cfg.SUPABASE_URL || '').replace(/\/$/, '') + '/functions/v1/game-api';
  async function ga(method, path, body) {
    var sb = w.adminSb, r0 = sb ? await sb.auth.getSession() : null, ses = r0 && r0.data && r0.data.session;
    if (!ses) throw new Error('Sign in again.');
    var uid = 'sb_' + ses.user.id, url = GA + path + (method === 'GET' ? (path.indexOf('?') < 0 ? '?' : '&') + 'userId=' + encodeURIComponent(uid) : '');
    var r = await fetch(url, { method: method, headers: { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY || '', Authorization: 'Bearer ' + ses.access_token },
      body: method === 'GET' ? undefined : JSON.stringify(Object.assign({ userId: uid }, body || {})) });
    var j = await r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); if (!j.ok) throw new Error(j.error || 'failed'); return j;
  }
  function injectDevCosts(tabs, host) {
    if ($('tab-devcosts')) return;
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'devcosts'; b.textContent = '🛠️ Dev Costs';
    var last = tabs.querySelector('[data-tab="tmtreasury"]'); (last || tabs.lastChild).after(b);
    var t = d.createElement('div'); t.id = 'tab-devcosts'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><h3>🛠️ Development costs</h3><div style="color:#888;font-size:12px;margin-bottom:8px">Only you can edit this. Players see it read-only in the Social Hub → "What it has cost to build TerraFormer".</div>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><input class="adm-input" id="dc-date" type="date" style="max-width:150px;margin:0"><input class="adm-input" id="dc-amt" type="number" step="0.01" min="0" placeholder="USD" style="max-width:110px;margin:0">'
      + '<select class="adm-input" id="dc-cat" style="max-width:170px;margin:0"><option>Developer time</option><option>AI tools</option><option>GitHub</option><option>Backend</option><option>Domains</option><option>Fuel for the brain</option><option>Marketing</option><option>Crypto / token</option><option>Hardware</option><option>Other</option></select>'
      + '<select class="adm-input" id="dc-phase" style="max-width:170px;margin:0"><option>Clark Fork Gold</option><option>TerraMine Online</option><option>TerraFormer.Online</option></select>'
      + '<input class="adm-input" id="dc-desc" maxlength="200" placeholder="What was it for?" style="flex:1;min-width:180px;margin:0"><button class="adm-btn small" id="dc-add">➕ Add</button></div>'
      + '<div id="dc-total" style="margin:10px 0;font-size:18px;font-weight:800;color:#ffd86b"></div>'
      + '<div style="overflow-x:auto"><table><thead><tr><th>Date</th><th>Category</th><th>Phase</th><th>What</th><th>USD</th><th></th></tr></thead><tbody id="dc-body"></tbody></table></div></div>';
    host.insertBefore(t, $('tab-players'));
    b.addEventListener('click', function () {
      d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); });
      d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); });
      b.classList.add('active'); t.classList.add('active'); loadDevCosts();
    });
    $('dc-add').onclick = async function () {
      try { await ga('POST', '/admin/dev-costs', { date: $('dc-date').value, amountUsd: $('dc-amt').value, category: $('dc-cat').value, phase: $('dc-phase').value, desc: $('dc-desc').value }); $('dc-amt').value = ''; $('dc-desc').value = ''; toast('Added', 'ok'); loadDevCosts(); } catch (e) { alert(e.message); }
    };
  }
  function injectBuybacks(tabs, host) {
    if ($('tab-buyback')) return;
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'buyback'; b.textContent = '🔁 Energy Buyback';
    var last = tabs.querySelector('[data-tab="devcosts"]') || tabs.querySelector('[data-tab="tmtreasury"]'); (last || tabs.lastChild).after(b);
    var t = d.createElement('div'); t.id = 'tab-buyback'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><h3>🔁 Energy buyback</h3><div style="color:#888;font-size:12px;margin-bottom:8px">25% of every PayPal payment is owed to buying Energy back for the treasury, which funds player rewards (the regulator\'s daily budget grows with the treasury). In the 2-year simulation (most players free, most cashing out), this held the price 2–4× higher in weak markets and kept the treasury about 25% fuller. Buy Energy on-chain into the vault, then log it here.</div>'
      + '<div id="bb-sum" style="display:flex;gap:14px;flex-wrap:wrap;font-size:14px;margin-bottom:10px"></div>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><input class="adm-input" id="bb-usd" type="number" step="0.01" min="0" placeholder="USD spent" style="max-width:120px;margin:0"><input class="adm-input" id="bb-tm" type="number" step="1" min="0" placeholder="Energy bought" style="max-width:140px;margin:0">'
      + '<input class="adm-input" id="bb-tx" placeholder="Transaction signature" style="flex:1;min-width:180px;margin:0"><input class="adm-input" id="bb-note" placeholder="Note" style="max-width:180px;margin:0"><button class="adm-btn small" id="bb-add">➕ Log buyback</button></div>'
      + '<div style="overflow-x:auto;margin-top:10px"><table><thead><tr><th>When</th><th>Kind</th><th>USD</th><th>Energy</th><th>Ref</th></tr></thead><tbody id="bb-body"></tbody></table></div></div>';
    host.insertBefore(t, $('tab-players'));
    b.addEventListener('click', function () {
      d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); });
      d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); });
      b.classList.add('active'); t.classList.add('active'); loadBuybacks();
    });
    $('bb-add').onclick = async function () {
      try { await ga('POST', '/admin/buybacks', { usd: $('bb-usd').value, tm: $('bb-tm').value, txSig: $('bb-tx').value, note: $('bb-note').value }); ['bb-usd', 'bb-tm', 'bb-tx', 'bb-note'].forEach(function (k) { $(k).value = ''; }); toast('Logged', 'ok'); loadBuybacks(); } catch (e) { alert(e.message); }
    };
  }
  function injectRoyalties(tabs, host) {
    if ($('tab-royalty')) return;
    var b = d.createElement('button'); b.className = 'adm-tab'; b.dataset.tab = 'royalty'; b.textContent = '🚁 Drone Royalty';
    var last = tabs.querySelector('[data-tab="buyback"]') || tabs.lastChild; last.after(b);
    var t = d.createElement('div'); t.id = 'tab-royalty'; t.className = 'adm-tab-body';
    t.innerHTML = '<div class="adm-card"><h3>🚁 Drone royalty</h3><div style="color:#888;font-size:12px;margin-bottom:8px">A share of ALL drone spending in the game (2D scout drones, 3D mine drones, upgrades, licences, the 3D helipad and drone run fees) is paid to the player below, in the same currency. It shows up as "Drone income" in their gold and Energy ledgers.</div>'
      + '<div id="ry-head" style="font-size:14px;margin-bottom:8px"></div>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><label style="font-size:12px;color:#aaa">Share %</label><input class="adm-input" id="ry-pct" type="number" min="0" max="50" step="1" style="max-width:80px;margin:0"><label style="font-size:12px;color:#aaa"><input type="checkbox" id="ry-on"> active</label><button class="adm-btn small" id="ry-save">💾 Save</button><button class="adm-btn small" id="ry-life">👑 Make lifetime member</button></div>'
      + '<div id="ry-days" style="overflow-x:auto;margin-bottom:8px"></div>'
      + '<div style="overflow-x:auto"><table><thead><tr><th>When</th><th>From</th><th>For</th><th>Gold</th><th>Energy</th></tr></thead><tbody id="ry-body"></tbody></table></div></div>';
    host.insertBefore(t, $('tab-players'));
    b.addEventListener('click', function () {
      d.querySelectorAll('.adm-tab').forEach(function (x) { x.classList.remove('active'); });
      d.querySelectorAll('.adm-tab-body').forEach(function (x) { x.classList.remove('active'); });
      b.classList.add('active'); t.classList.add('active'); loadRoyalties();
    });
    $('ry-save').onclick = async function () { try { await ga('POST', '/admin/royalties', { pct: Number($('ry-pct').value) / 100, active: $('ry-on').checked }); toast('Saved', 'ok'); loadRoyalties(); } catch (e) { alert(e.message); } };
    $('ry-life').onclick = async function () { try { var r = await ga('GET', '/admin/royalties'); if (!confirm('Grant lifetime membership to ' + (r.drone.displayName || r.drone.userId) + '?')) return; await ga('POST', '/membership/admin-grant', { targetUserId: r.drone.userId, type: 'lifetime' }); toast('Lifetime membership granted', 'ok'); loadRoyalties(); } catch (e) { alert(e.message); } };
  }
  async function loadRoyalties() {
    try {
      var r = await ga('GET', '/admin/royalties'), x = r.drone || {};
      $('ry-head').innerHTML = '<b style="color:#ffd86b">' + esc(x.displayName || '?') + '</b> <span style="color:#888">' + esc(x.email || '') + ' · ' + esc(x.userId || '') + '</span> · ' + (x.member ? '<span style="color:#7cff9b">member' + (x.membership && x.membership.type ? ' (' + esc(x.membership.type) + ')' : '') + '</span>' : '<span style="color:#ff9a7a">not a member</span>')
        + '<br>Paid so far: <b style="color:#ffd86b">' + fmt(x.totalGold) + ' gold</b> + <b style="color:#7fd8ff">' + fmt(x.totalTm) + ' Energy</b> from ' + fmt(x.count) + ' drone sales' + (x.lastAt ? ' · last ' + when(x.lastAt) : '');
      $('ry-pct').value = Math.round((Number(x.pct) || 0) * 100); $('ry-on').checked = !!x.active;
      var days = Object.keys(x.days || {}).sort().reverse().slice(0, 14);
      $('ry-days').innerHTML = days.length ? '<table><thead><tr><th>Day</th><th>Gold</th><th>Energy</th></tr></thead><tbody>' + days.map(function (k) { return '<tr><td>' + esc(k) + '</td><td>' + fmt(x.days[k].gold) + '</td><td>' + fmt(x.days[k].tm) + '</td></tr>'; }).join('') + '</tbody></table>' : '';
      $('ry-body').innerHTML = (x.log || []).map(function (e) { return '<tr><td>' + when(e.at) + '</td><td>' + esc(e.from) + '</td><td>' + esc(e.what) + '</td><td>' + fmt(e.gold) + '</td><td>' + fmt(e.tm) + '</td></tr>'; }).join('') || '<tr><td colspan="5" style="color:#888">No drone sales yet.</td></tr>';
    } catch (e) { $('ry-body').innerHTML = '<tr><td colspan="5" style="color:#f99">' + esc(e.message) + '</td></tr>'; }
  }
  async function loadBuybacks() {
    try {
      var r = await ga('GET', '/admin/buybacks');
      $('bb-sum').innerHTML = '<span>Owed: <b style="color:#ffd86b">$' + fmt(r.owedUsd) + '</b></span><span>Bought: <b style="color:#7cff9b">$' + fmt(r.boughtUsd) + '</b> (' + fmt(r.boughtTm) + ' Energy)</span><span>Outstanding: <b style="color:' + (r.outstandingUsd > 0 ? '#ff9a7a' : '#7cff9b') + '">$' + fmt(r.outstandingUsd) + '</b></span>';
      $('bb-body').innerHTML = (r.entries || []).map(function (e) { return '<tr><td>' + when(e.created_at) + '</td><td>' + esc(e.kind) + '</td><td>$' + fmt(e.usd) + '</td><td>' + (e.tm ? fmt(e.tm) : '') + '</td><td>' + esc(e.tx_sig ? short(e.tx_sig) : (e.note || '')) + '</td></tr>'; }).join('') || '<tr><td colspan="5" style="color:#888">Nothing yet.</td></tr>';
    } catch (e) { $('bb-body').innerHTML = '<tr><td colspan="5" style="color:#f99">' + esc(e.message) + '</td></tr>'; }
  }
  async function loadDevCosts() {
    try {
      var r = await ga('GET', '/dev-costs');
      $('dc-total').textContent = 'Total: $' + fmt(r.totalUsd) + (r.treasury && r.treasury.usd ? '  (spent $' + fmt(r.spentUsd) + ' + treasury ' + fmt(r.treasury.tm) + ' Energy ≈ $' + fmt(r.treasury.usd) + ', live)' : '') + (r.since ? '  · since ' + r.since : '');
      $('dc-body').innerHTML = (r.entries || []).slice().reverse().map(function (e) {
        return '<tr><td>' + esc(e.date) + '</td><td>' + esc(e.category) + '</td><td>' + esc(e.phase || '') + '</td><td>' + esc(e.desc || '') + (e.estimate ? ' <i style="color:#888">(estimate)</i>' : '') + '</td><td>$' + fmt(e.amountUsd) + '</td><td><button class="adm-btn small" data-dcdel="' + esc(e.id) + '">✕</button></td></tr>';
      }).join('') || '<tr><td colspan="6" style="color:#888">No entries.</td></tr>';
      d.querySelectorAll('[data-dcdel]').forEach(function (x) { x.onclick = async function () { if (!confirm('Remove this entry?')) return; try { await ga('POST', '/admin/dev-costs', { removeId: x.getAttribute('data-dcdel') }); loadDevCosts(); } catch (e) { alert(e.message); } }; });
    } catch (e) { $('dc-body').innerHTML = '<tr><td colspan="6" style="color:#f99">' + esc(e.message) + '</td></tr>'; }
  }

  /* ── users ───────────────────────────────────────────────────────────── */
  var users = [];
  async function loadUsers() {
    $('tmu-body').innerHTML = '<tr><td colspan="8" style="color:#888;padding:16px;text-align:center">Loading…</td></tr>';
    try {
      users = []; var page = 1, more = true;
      while (more && page <= 20) {
        var r = await call('admin_users', { page: page, perPage: 200 });
        users = users.concat(r.rows || []); more = (r.rows || []).length === 200; page++;
      }
      renderUsers();
    } catch (e) { $('tmu-body').innerHTML = '<tr><td colspan="8" style="color:#ff8080;padding:16px">' + esc(e.message) + '</td></tr>'; }
  }
  function renderUsers() {
    var q = String(($('tmu-q') || {}).value || '').toLowerCase();
    var list = users.filter(function (u) {
      return !q || [u.email, u.displayName, (u.wallets || []).join(' '), u.id].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    var totTm = list.reduce(function (t, u) { return t + (u.tm || 0); }, 0);
    $('tmu-count').textContent = list.length + ' of ' + users.length + ' users · ' + fmt(totTm) + ' Energy held in game';
    $('tmu-body').innerHTML = list.map(function (u) {
      return '<tr><td><b class="pi-name" data-insight="sb_' + esc(u.id) + '" title="Open player insight">' + esc(u.displayName || '—') + '</b><br><span style="color:#aaa;font-size:11px">' + esc(u.walletLogin ? 'wallet sign-in' : u.email) +
        (u.confirmed ? '' : ' <span style="color:#f90">(unconfirmed)</span>') + (u.banned ? ' <span style="color:#f55">BANNED</span>' : '') + '</span></td>' +
        '<td style="font-size:11px">' + esc(when(u.createdAt)) + '<br><span style="color:#888">' + esc(when(u.lastSignIn)) + '</span></td>' +
        '<td>' + COIN + ' ' + fmt(u.tm) + '</td><td>' + fmt(u.gold) + '</td><td>' + (u.level || 1) + '</td><td>' + (u.plots || 0) + '</td>' +
        '<td style="font-size:11px">' + (u.member ? '<span style="color:#ffd700">👑 ' + esc(u.member) + '</span>' + (u.memberUntil ? '<br>' + esc(new Date(u.memberUntil).toLocaleDateString()) : '') : '—') + '</td>' +
        '<td style="font-size:11px">' + ((u.wallets || []).map(function (a) { return '<a target="_blank" rel="noopener" href="https://solscan.io/account/' + esc(a) + '">' + esc(short(a)) + '</a>'; }).join('<br>') || '—') + '</td></tr>';
    }).join('') || '<tr><td colspan="8" style="color:#888;padding:16px;text-align:center">No users match.</td></tr>';
  }

  /* ── treasury + withdrawals ──────────────────────────────────────────── */
  async function loadTreasury() {
    try {
      var s = await call('admin_status');
      $('tmt-status').innerHTML = '<h3>' + COIN + ' Energy treasury</h3>' +
        '<div style="display:flex;gap:18px;flex-wrap:wrap;font-size:13px">' +
        '<div>Treasury <a target="_blank" rel="noopener" href="https://solscan.io/account/' + esc(s.treasury) + '">' + esc(short(s.treasury)) + '</a><br><b>' + (s.treasuryTm == null ? '—' : fmt(s.treasuryTm)) + ' Energy</b></div>' +
        '<div>Open withdrawals<br><b>' + s.openWithdrawals + ' · ' + fmt(s.openWithdrawTm) + ' Energy</b></div>' +
        (s.payoutWallet ? '<div>Payout hot wallet ' + esc(short(s.payoutWallet)) + '<br><b>' + fmt(s.payoutTm) + ' Energy · ' + (s.payoutSol || 0).toFixed(4) + ' SOL</b></div>'
                        : '<div>Automatic payouts<br><b style="color:#f90">off</b> (TM_PAYOUT_KEY not set)</div>') +
        '<div>RPC<br><span style="font-size:11px;color:#aaa">' + esc((s.rpcs || []).join(', ')) + '</span></div></div>';
      renderCashout(s);
    } catch (e) { $('tmt-status').innerHTML = '<span style="color:#ff8080">' + esc(e.message) + '</span>'; }
    try {
      var r = await call('admin_withdrawals');
      var col = { pending: '#ffd86b', sending: '#7fd8ff', paid: '#7cff9b', rejected: '#ff9a9a' };
      $('tmt-body').innerHTML = (r.rows || []).map(function (x) {
        var open = x.status === 'pending';
        return '<tr><td style="font-size:12px">' + esc(x.email || x.user_id) + '</td><td>' + COIN + ' ' + fmt(x.amount) + (x.net != null ? '<br><span style="color:#aaa;font-size:10px">send ' + fmt(x.net) + ' · fee ' + fmt(x.fee) + (x.usd_value != null ? ' · $' + fmt(x.usd_value) : '') + '</span>' : '') + '</td>' +
          '<td style="font-size:11px"><a target="_blank" rel="noopener" href="https://solscan.io/account/' + esc(x.wallet) + '">' + esc(short(x.wallet)) + '</a></td>' +
          '<td style="color:' + (col[x.status] || '#ccc') + ';font-weight:700">' + esc(x.status) +
          (x.tx_sig ? ' <a target="_blank" rel="noopener" href="https://solscan.io/tx/' + esc(x.tx_sig) + '">tx↗</a>' : '') + (x.note ? '<br><span style="color:#888;font-size:10px">' + esc(x.note) + '</span>' : '') + '</td>' +
          '<td style="font-size:11px">' + esc(when(x.created_at)) + '</td><td>' +
          (open ? '<button class="adm-btn small green" data-a="send" data-id="' + x.id + '">Send</button> ' +
                  '<button class="adm-btn small" data-a="paid" data-id="' + x.id + '">Mark paid</button> ' +
                  '<button class="adm-btn small danger" data-a="reject" data-id="' + x.id + '">Reject</button>' : '') + '</td></tr>';
      }).join('') || '<tr><td colspan="6" style="color:#888;padding:16px;text-align:center">No withdrawal requests yet.</td></tr>';
      $('tmt-body').querySelectorAll('button[data-a]').forEach(function (b) {
        b.onclick = async function () {
          var id = b.dataset.id, a = b.dataset.a;
          try {
            if (a === 'reject') { if (!confirm('Reject and refund this withdrawal?')) return; await call('admin_reject', { id: id, note: prompt('Reason (shown to the player):', 'Rejected') || 'Rejected' }); }
            if (a === 'paid') { var sig = prompt('Transaction signature of the Energy you sent:'); if (!sig) return; await call('admin_mark_paid', { id: id, signature: sig.trim() }); }
            if (a === 'send') { if (!confirm('Send this withdrawal now from the payout hot wallet?')) return; b.disabled = true; b.textContent = 'Sending…'; var r2 = await call('admin_send', { id: id }); if (r2.pending) alert(r2.error + '\n' + r2.signature); }
            toast('Done', 'ok'); loadTreasury();
          } catch (e) { alert(e.message); b.disabled = false; loadTreasury(); }
        };
      });
    } catch (e) { $('tmt-body').innerHTML = '<tr><td colspan="6" style="color:#ff8080;padding:16px">' + esc(e.message) + '</td></tr>'; }
  }

  /* ── economy regulator (tm_economy) ──────────────────────────────────── */
  function renderEconomy(s) {
    var e = s.economy || {}, p = e.params || {}, m = e.metrics || {}, mk = e.market || {};
    var auto = e.auto !== false;
    var rows = (s.economyLog || []).map(function (l) {
      var q = l.params || {};
      return '<tr><td style="font-size:11px;white-space:nowrap">' + esc(when(l.ts)) + '</td><td>×' + q.rewardMult + '</td><td>' + (q.convertFeeBp / 100) + '%</td><td>' + (q.cashoutFeeBp / 100) + '%</td><td>$' + fmt(q.globalDailyUsd) + '</td><td>' + (q.autoPaused ? '⏸' : '✓') + '</td>' +
        '<td style="font-size:10px;color:#aaa">' + esc((l.reasons || []).join(' · ')) + '</td></tr>';
    }).join('');
    return '<hr style="border-color:rgba(255,255,255,.08);margin:14px 0">' +
      '<h3>🧭 Economy auto-regulator ' + (auto ? '<span style="color:#7cff9b;font-size:12px">ON</span>' : '<span style="color:#f90;font-size:12px">OFF</span>') + '</h3>' +
      '<div style="font-size:12px;color:#bbb;margin-bottom:8px">Every 30 minutes it reads the Energy market, the treasury and in-game flows, and adjusts mining rewards, fees and the daily cash-out ceiling. Last run: ' + esc(when(e.updated_at)) + '</div>' +
      '<div style="display:flex;gap:18px;flex-wrap:wrap;font-size:13px;margin-bottom:8px">' +
      '<div>Mining reward<br><b>×' + (p.rewardMult != null ? p.rewardMult : 1) + '</b></div>' +
      '<div>Energy→gold fee<br><b>' + ((p.convertFeeBp || 500) / 100) + '%</b></div>' +
      '<div>Cash-out fee<br><b>' + ((p.cashoutFeeBp || 500) / 100) + '%</b></div>' +
      '<div>Cash-out ceiling/day<br><b>$' + fmt(p.globalDailyUsd) + '</b></div>' +
      '<div>Circuit breaker<br><b style="color:' + (p.autoPaused ? '#f90' : '#7cff9b') + '">' + (p.autoPaused ? 'PAUSED — ' + esc(p.pauseReason || '') : 'normal') + '</b></div>' +
      '<div>Treasury<br><b>' + fmt(m.treasuryTm) + ' Energy</b></div>' +
      '<div>Players hold<br><b>' + fmt(m.inGameTm) + ' Energy</b> (' + fmt((p.liability || 0) * 100) + '%)</div>' +
      '<div>24h minted / converted<br><b>' + fmt(m.minted24h) + ' / ' + fmt(m.converted24h) + '</b></div>' +
      '<div>Liquidity / 24h vol<br><b>$' + fmt(mk.liquidityUsd) + ' / $' + fmt(mk.volume24Usd) + '</b></div></div>' +
      '<button class="adm-btn small" id="tme-auto">' + (auto ? 'Turn regulator off (hold values)' : 'Turn regulator on') + '</button>' +
      (rows ? '<div style="overflow-x:auto;margin-top:10px"><table><thead><tr><th>When</th><th>Reward</th><th>Convert fee</th><th>Cash-out fee</th><th>Ceiling</th><th>Cash-outs</th><th>Why</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '');
  }

  /* ── payout model: how much all players / one player can earn per day ── */
  var PM_DEF = { minGoldPerTm: 10, runwayDays: 730, mcapPctPerYear: 5, minUsdPerPlayerDay: 0.02, maxUsdPerPlayerDay: 2, shareMult: 2, minPlayers: 5, liquidityPctPerDay: 0.5, maxShareOfBudget: 0.5, goalUsdPerDay: 10, growthTreasuryPctPerDay: 2, revenueSharePct: 50, maxLiability: 1 };
  function pmCalc(S, tre, price, mcap, liq, players) {   // mirrors game-api/regulate.js payoutModel
    var lim = { runway: tre / Math.max(30, S.runwayDays) };
    if (price > 0 && mcap > 0) lim.marketCap = (mcap * S.mcapPctPerYear / 100 / 365) / price;
    if (price > 0 && liq > 0) lim.liquidity = (liq * S.liquidityPctPerDay / 100) / price;
    var budget = Math.min.apply(null, Object.keys(lim).map(function (k) { return lim[k]; }));
    var binding = Object.keys(lim).filter(function (k) { return lim[k] === budget; })[0];
    var eff = Math.max(S.minPlayers, players || 0), per = budget / eff * S.shareMult;
    if (price > 0) per = Math.max(S.minUsdPerPlayerDay / price, Math.min(S.maxUsdPerPlayerDay / price, per));
    per = Math.max(0, Math.min(per, budget * Math.max(0.01, Math.min(1, S.maxShareOfBudget))));
    return { budget: budget, per: per, binding: binding, eff: eff, runway: budget > 0 ? tre / budget : null };
  }
  function renderPayoutModel(s) {
    var e = s.economy || {}, m = e.metrics || {}, mk = e.market || {}, S = Object.assign({}, PM_DEF, e.settings || {});
    var tre = Number(m.treasuryTm || 0), price = Number(mk.priceUsd || 0), mcap = Number(mk.mcapUsd || 0), liq = Number(mk.liquidityUsd || 0), pl = Number(m.players24h || 0);
    var fields = [['minGoldPerTm', 'Energy floor price (gold per Energy)', 'Energy is always worth at least this much gold. The regulator raises it automatically when Energy\'s dollar price beats gold\'s dollar price (gold packs). Used for Energy→gold conversion, gold→Energy auto-conversion and merchant gold prices.'],
      ['runwayDays', 'Treasury runway (days)', 'The treasury must last this long even if the full budget is paid every day'],
      ['mcapPctPerYear', 'Market-cap share per year (%)', 'At most this % of Energy market cap goes to players per year — the budget rises and falls with the coin'],
      ['minUsdPerPlayerDay', 'Min $ / player / day', 'Floor for one player\'s daily allowance'],
      ['maxUsdPerPlayerDay', 'Max $ / player / day', 'Ceiling for one player\'s daily allowance'],
      ['shareMult', 'Top-player share (× fair share)', 'Active players can earn up to this multiple of an even split'],
      ['minPlayers', 'Split as if at least N players', 'Stops one early player taking the whole budget'],
      ['liquidityPctPerDay', 'Max % of pool liquidity / day', 'Only applies once the pool reports liquidity'],
      ['maxShareOfBudget', 'Max share of budget for one player (0–1)', '1 = a single player may earn the whole daily budget (useful while you are the only player)'],
      ['goalUsdPerDay', 'Growth goal: $ / day at full weight', 'A full-weight player earns about this much Energy a day, valued at the price Energy has at the cash-out market-cap goal ($100k) — 10 ≈ $300/month at the goal. Cash-outs stay closed below the goal and limited per day above it.'],
      ['growthTreasuryPctPerDay', 'Growth ceiling (% of treasury / day)', 'Most the growth rewards may hand out per day, as a % of the treasury'],
      ['revenueSharePct', 'Revenue-backed pool (% of real income)', 'This % of the last 24 h of real income (PayPal + Energy deposits) is added to the daily rewards. Buy that much Energy back into the vault to keep it backed.'],
      ['maxLiability', 'Max Energy in the game (× treasury)', 'Above this, treasury-funded rewards scale down so player balances never outgrow the treasury by much']];
    var h = '<hr style="border-color:rgba(255,255,255,.08);margin:14px 0"><h3>💸 Payout model — what players can earn per day</h3>' +
      '<div style="font-size:12px;color:#bbb;margin-bottom:8px">Daily Energy budget = the smallest of: treasury ÷ runway, market-cap share, liquidity share. Each player\'s allowance = fair share × top-player share, kept between the $ floor and ceiling. Earnings above a player\'s allowance are banked and paid on later days, never lost. <b>Growth rewards</b> lift each player\'s allowance toward the $ goal valued at the cash-out market-cap goal, within the growth ceiling, plus the revenue-backed pool. Saved settings apply at the regulator\'s next run (within 30 minutes).</div>' + (function () { var G = (e.params || {}).growth; return G ? '<div style="font-size:12px;color:#9effc2;margin-bottom:8px">Growth now: up to <b>' + fmt(G.capGoalTm) + ' Energy/day</b> per full-weight player (≈ $' + fmt(G.goalUsdPerDay) + '/day at the $' + fmt(G.goalMcapUsd) + ' goal) · growth budget ' + fmt(G.growthTm) + ' Energy/day · revenue pool $' + G.revenueUsd24h + ' (24 h) → ' + fmt(G.revenueTm) + ' Energy' + (G.liabilityScale < 1 ? ' · scaled to ' + Math.round(G.liabilityScale * 100) + '% (Energy held in the game is high)' : '') + ' — <b>buy $' + (G.revenueUsd24h * (S.revenueSharePct || 50) / 100).toFixed(2) + ' of Energy into the vault</b> to back the revenue pool.</div>' : ''; })() +
      '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px">' + fields.map(function (f) {
        return '<label style="font-size:12px;color:#ccc" title="' + esc(f[2]) + '">' + esc(f[1]) + '<br><input class="adm-input" data-pm="' + f[0] + '" type="number" step="any" value="' + esc(S[f[0]]) + '" style="width:100%"></label>'; }).join('') + '</div>' +
      '<div id="tmpm-preview" style="margin-top:10px"></div><button class="adm-btn small" id="tmpm-save" style="margin-top:8px">Save payout model</button>';
    return h;
  }
  function wirePayoutModel(s) {
    var box = $('tmpm-preview'); if (!box) return;
    var e = s.economy || {}, m = e.metrics || {}, mk = e.market || {};
    var tre = Number(m.treasuryTm || 0), price = Number(mk.priceUsd || 0), mcap = Number(mk.mcapUsd || 0), liq = Number(mk.liquidityUsd || 0), pl = Number(m.players24h || 0);
    function read() { var S = Object.assign({}, PM_DEF); d.querySelectorAll('[data-pm]').forEach(function (i) { var v = Number(i.value); if (isFinite(v)) S[i.getAttribute('data-pm')] = v; }); return S; }
    function usd(tm, p) { return p ? '$' + (tm * p).toFixed(tm * p < 1 ? 4 : 2) : '—'; }
    function draw() {
      var S = read(), now = pmCalc(S, tre, price, mcap, liq, pl);
      var rows = [mcap, 10000, 100000, 1000000, 10000000].map(function (mc, i) {
        var pr = mcap > 0 && price > 0 ? price * mc / mcap : 0, r = pmCalc(S, tre, pr, mc, i === 0 ? liq : 0, i === 0 ? pl : Math.max(pl, [0, 25, 100, 500, 2000][i]));
        return '<tr><td>' + (i === 0 ? '<b>now</b> ' : '') + '$' + fmt(mc) + '</td><td>' + (i === 0 ? fmt(pl) : r.eff) + '</td><td>' + fmt(Math.round(r.budget)) + ' Energy<br><span style="color:#aaa">' + usd(r.budget, pr) + '/day</span></td><td>' + fmt(Math.round(r.per)) + ' Energy<br><span style="color:#7cff9b">' + usd(r.per, pr) + '/day</span></td><td>' + esc(r.binding) + '</td><td>' + (r.runway ? fmt(Math.round(r.runway)) + ' d' : '—') + '</td></tr>';
      }).join('');
      var gptNow = Number((e.params || {}).goldPerTm) || S.minGoldPerTm;
      box.innerHTML = '<div style="font-size:13px;margin-bottom:6px">Exchange rate now: <b>' + fmt(Math.max(gptNow, S.minGoldPerTm)) + ' gold per Energy</b> (Energy → gold pays this less the fee; gold → Energy costs it plus 2× the fee) · Budget <b>' + fmt(Math.round(now.budget)) + ' Energy/day</b> (' + usd(now.budget, price) + ') · per player up to <b>' + fmt(Math.round(now.per)) + ' Energy</b> (' + usd(now.per, price) + ') · limited by <b>' + esc(now.binding) + '</b></div>' +
        '<div style="overflow-x:auto"><table><thead><tr><th>Market cap</th><th>Players</th><th>Daily budget</th><th>Per player / day</th><th>Limited by</th><th>Treasury runway at full payout</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div style="font-size:11px;color:#999;margin-top:4px">Scenarios assume the treasury stays at ' + fmt(tre) + ' Energy and the price scales with market cap; player counts are illustrative.</div>';
    }
    d.querySelectorAll('[data-pm]').forEach(function (i) { i.oninput = draw; });
    draw();
    $('tmpm-save').onclick = async function () {
      try { var r = await call('admin_economy_settings', { settings: read() }); toast('Saved — ' + (r.note || ''), 'ok'); loadTreasury(); } catch (er) { alert(er.message); }
    };
  }

  /* ── cash-out rules (tm_cashout_config) ──────────────────────────────── */
  function renderCashout(s) {
    var c = s.cashout || {}, m = s.market || {};
    var open = c.enabled && Number(m.mcapUsd || 0) >= Number(c.gate_mcap_usd || 0);
    var lvl = c.level_daily_usd || {}, tiers = c.mcap_tiers || [];
    $('tmt-cashout').innerHTML = '<h3>⬆️ Cash-out rules</h3>' +
      '<div style="display:flex;gap:18px;flex-wrap:wrap;font-size:13px;margin-bottom:10px">' +
      '<div>Status<br><b style="color:' + (open ? '#7cff9b' : '#f90') + '">' + (open ? 'OPEN' : (c.enabled ? 'LOCKED (below gate)' : 'PAUSED')) + '</b></div>' +
      '<div>Energy market cap<br><b>$' + fmt(m.mcapUsd) + '</b> / gate $' + fmt(c.gate_mcap_usd) + '</div>' +
      '<div>Price<br><b>$' + fmt(m.priceUsd) + '</b></div>' +
      '<div>Fee<br><b>' + (Number(c.fee_bp || 0) / 100) + '%</b> · min ' + fmt(c.min_tm) + ' Energy</div>' +
      '<div>Whole-game daily cap<br><b>$' + fmt(c.global_daily_usd) + '</b></div></div>' +
      '<div style="font-size:12px;color:#bbb">Per-player daily limit = level base × market-cap tier' + ' × member ' + c.member_mult + '<br>' +
      'Level base (USD/day): ' + Object.keys(lvl).map(function (k) { return 'L' + k + ' $' + lvl[k]; }).join(' · ') + '<br>' +
      'Market-cap tiers: ' + tiers.map(function (t) { return '$' + fmt(t.mcap) + ' → ×' + t.mult; }).join(' · ') + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
      '<button class="adm-btn small" id="tmc-toggle">' + (c.enabled ? 'Pause cash-outs' : 'Resume cash-outs') + '</button>' +
      '<button class="adm-btn small" id="tmc-edit">Edit rules (JSON)</button></div>' + renderPayoutModel(s) + renderEconomy(s);
    try { wirePayoutModel(s); } catch (_) {}
    var ea = $('tme-auto');
    if (ea) ea.onclick = async function () {
      var on = !(s.economy && s.economy.auto !== false);
      try { await call('admin_economy_auto', { auto: on }); loadTreasury(); } catch (e) { alert(e.message); }
    };
    $('tmc-toggle').onclick = async function () {
      try { await call('admin_cashout_set', { config: { enabled: !c.enabled } }); loadTreasury(); } catch (e) { alert(e.message); }
    };
    $('tmc-edit').onclick = async function () {
      var cur = { gate_mcap_usd: c.gate_mcap_usd, fee_bp: c.fee_bp, min_tm: c.min_tm, level_daily_usd: lvl, mcap_tiers: tiers, member_mult: c.member_mult, global_daily_usd: c.global_daily_usd };
      var txt = prompt('Cash-out rules (JSON). fee_bp 500 = 5%.', JSON.stringify(cur));
      if (!txt) return;
      try { await call('admin_cashout_set', { config: JSON.parse(txt) }); toast('Saved', 'ok'); loadTreasury(); } catch (e) { alert(e.message); }
    };
  }

  var iv = setInterval(function () { if (d.querySelector('.adm-tabs')) { clearInterval(iv); inject(); } }, 300);
  w.TMAdmin = { loadUsers: loadUsers, loadTreasury: loadTreasury };
})(window, document);
