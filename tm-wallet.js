/* ─────────────────────────────────────────────────────────────────────────────
   ARAYA Energy (⚡) wallet — browser side.
   Ported from X3S.tech's araya-wallet.js (the version that fixed mobile deep
   links, Token-2022 detection and Solflare blockhash handling), pointed at the
   Energy mint and at our own `tm-wallet` Edge Function.

     TMWallet.connect()        Phantom / Solflare; real approval popup
     TMWallet.link()           signMessage proof → wallet linked to this account
     TMWallet.status()         linked wallets, on-chain Energy, in-game Energy
     TMWallet.deposit(amount)  signAndSend a Energy transfer to the treasury, then the
                               server verifies it on chain and credits in-game Energy
     TMWallet.withdraw(a, w)   queue a withdrawal to a linked wallet
     TMWallet.deepLinks()      open this page inside Phantom / Solflare on mobile
     TMWallet.renderPanel(el)  the whole Energy Wallet panel UI
   ───────────────────────────────────────────────────────────────────────────── */
(function (w, d) {
  'use strict';
  if (w.TMWallet) return;
  var cfg = w.RUNTIME_CONFIG || {};
  var MINT = cfg.TOKEN_MINT || 'FwHB1xfXJWRz4ogkEdrt3LX7j9tQYkVwmN8Wi7eupump';
  var TOKEN_2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
  var COIN = 'images/brand/energy-coin-64.webp?v=2';

  function fnUrl() { return (cfg.SUPABASE_URL || '').replace(/\/+$/, '') + '/functions/v1/tm-wallet'; }
  function sb() { return w.__cfgSupabase || null; }
  async function accessToken() {
    var c = sb();
    if (c && c.auth) { try { var r = await c.auth.getSession(); var t = r && r.data && r.data.session && r.data.session.access_token; if (t) return t; } catch (_) {} }
    try { var p = w.cfgGame && w.cfgGame.getPlayer && w.cfgGame.getPlayer(); if (p && p.token && /^sb_/.test(p.userId || '')) return p.token; } catch (_) {}
    return null;
  }
  async function call(action, body) {
    var tok = await accessToken();
    var headers = { 'Content-Type': 'application/json', apikey: cfg.SUPABASE_ANON_KEY || '' };
    if (tok) headers.Authorization = 'Bearer ' + tok;
    else if (action !== 'config') throw new Error('Sign in with your email first, then connect your wallet.');
    else headers.Authorization = 'Bearer ' + (cfg.SUPABASE_ANON_KEY || '');
    var r;
    try { r = await fetch(fnUrl(), { method: 'POST', headers: headers, body: JSON.stringify(Object.assign({ action: action }, body || {})) }); }
    catch (_) { throw new Error('The wallet service is not reachable right now — check your connection and try again.'); }
    var j; try { j = await r.json(); } catch (_) { throw new Error('Wallet service unavailable (' + r.status + ')'); }
    if (!j.ok && !j.pending) { var e = new Error(j.error || ('request failed (' + r.status + ')')); e.status = r.status; e.body = j; throw e; }
    return j;
  }
  async function serverRpc(method, params) { var j = await call('rpc', { method: method, params: params || [] }); return j.result; }

  /* ── provider + mobile deep links (same rules as X3S) ──────────────────── */
  function provider() {
    if (w.phantom && w.phantom.solana && w.phantom.solana.isPhantom) return w.phantom.solana;
    if (w.solana && w.solana.isPhantom) return w.solana;
    if (w.solflare && w.solflare.isSolflare) return w.solflare;
    return w.solana || null;
  }
  function isMobile() { return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''); }
  function isAndroid() { return /Android/i.test(navigator.userAgent || ''); }
  function hasProvider() { return !!provider(); }
  function deepLinks() {
    var url = encodeURIComponent(location.href.split('#')[0]);
    var ref = encodeURIComponent(location.origin);
    var u = {
      phantom: 'https://phantom.app/ul/browse/' + url + '?ref=' + ref,
      solflare: 'https://solflare.com/ul/v1/browse/' + url + '?ref=' + ref
    };
    if (isAndroid()) {
      var PKG = { phantom: 'app.phantom', solflare: 'com.solflare.mobile' };
      Object.keys(PKG).forEach(function (k) {
        u[k] = 'intent://' + u[k].replace(/^https:\/\//, '') + '#Intent;scheme=https;package=' + PKG[k] +
               ';S.browser_fallback_url=' + encodeURIComponent(u[k]) + ';end';
      });
    }
    return u;
  }

  /* ── "Get a wallet" helper: shown whenever there is no Solana wallet to connect to ── */
  var PUMP = 'https://pump.fun/coin/' + MINT;
  function help(reason) {
    var old = d.getElementById('tmw-help'); if (old) old.remove();
    var mob = isMobile(), dl = deepLinks(), ov = d.createElement('div'); ov.id = 'tmw-help';
    ov.style.cssText = 'position:fixed;inset:0;z-index:100900;background:rgba(0,0,0,.8);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:max(14px,env(safe-area-inset-top)) 12px 14px';
    var btn = function (href, label, sub, bg, bd) { return '<a href="' + esc(href) + '"' + (/^https:\/\/(phantom\.com|solflare\.com|pump\.fun)/.test(href) ? ' target="_blank" rel="noopener"' : '') + ' style="display:block;text-decoration:none;margin:8px 0;padding:12px 14px;border-radius:11px;background:' + bg + ';border:1px solid ' + bd + ';color:#fff"><b style="font-size:14px">' + label + '</b>' + (sub ? '<div style="font-size:11.5px;opacity:.8;margin-top:2px">' + sub + '</div>' : '') + '</a>'; };
    var h = '<div style="width:min(420px,100%);background:#0f1422;border:1px solid rgba(255,216,107,.45);border-radius:14px;padding:16px;color:#e6e9f2;font:13px/1.5 system-ui,sans-serif">'
      + '<div style="display:flex;align-items:center"><b style="flex:1;font-size:16px;color:#ffd86b">👛 Set up a wallet for Energy</b><button id="tmw-help-x" style="background:none;border:1px solid #444;color:#ccc;border-radius:8px;padding:4px 9px;cursor:pointer">✕</button></div>'
      + (reason ? '<div style="margin:8px 0;color:#ffb59a">' + esc(reason) + '</div>' : '')
      + '<div style="margin:6px 0 4px;color:#aab3c8">You only need a wallet to deposit or cash out ARAYA Energy — the game itself is free to play. We support <b>Phantom</b> and <b>Solflare</b>.</div>';
    if (mob) {
      h += '<div style="margin-top:10px;font-weight:800;color:#fff">1. Already have the app? Open the game inside it:</div>'
        + btn(dl.phantom, '👻 Open in Phantom', 'Opens TerraFormer in Phantom\'s built-in browser — then tap Connect', '#4e44ce', 'rgba(150,130,255,.6)')
        + btn(dl.solflare, '☀️ Open in Solflare', 'Opens TerraFormer in Solflare\'s built-in browser', '#7a3d0a', 'rgba(255,170,80,.6)')
        + '<div style="margin-top:10px;font-weight:800;color:#fff">2. No wallet app yet? Install one (free):</div>'
        + btn('https://phantom.com/download', '⬇️ Get the Phantom app', 'App Store / Google Play', '#1b2238', 'rgba(150,130,255,.4)')
        + btn('https://solflare.com/download', '⬇️ Get the Solflare app', 'App Store / Google Play', '#1b2238', 'rgba(255,170,80,.4)')
        + '<div style="font-size:11.5px;color:#8a93a8">Create your wallet in the app, then come back and use “Open in Phantom / Solflare” above. Sign in to TerraFormer there with the same email.</div>';
    } else {
      h += '<div style="margin-top:10px;font-weight:800;color:#fff">1. Install a wallet browser extension (free):</div>'
        + btn('https://phantom.com/download', '👻 Install Phantom', 'Chrome, Brave, Edge or Firefox extension', '#4e44ce', 'rgba(150,130,255,.6)')
        + btn('https://solflare.com/download', '☀️ Install Solflare', 'Chrome, Brave, Edge or Firefox extension', '#7a3d0a', 'rgba(255,170,80,.6)')
        + '<div style="font-size:11.5px;color:#8a93a8">2. Create (or import) your wallet in the extension. 3. Come back here and reload this page — then tap <b>Connect &amp; link wallet</b>.</div>'
        + '<button id="tmw-help-reload" style="width:100%;margin-top:8px;padding:10px;border-radius:10px;border:1px solid rgba(124,255,155,.5);background:rgba(124,255,155,.1);color:#bff5cf;font-weight:800;cursor:pointer">↻ I installed it — reload</button>';
    }
    h += '<div style="margin-top:12px;font-weight:800;color:#fff">Buy ARAYA Energy</div>'
      + btn(PUMP, '⚡ Buy ARAYA Energy on pump.fun ↗', 'Swap SOL for Energy in your wallet, then deposit it in the game', '#2d2108', 'rgba(255,216,107,.6)')
      + '<div style="font-size:11px;color:#6f788c;word-break:break-all">Token: ' + esc(MINT) + '</div></div>';
    ov.innerHTML = h; d.body.appendChild(ov);
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    d.getElementById('tmw-help-x').onclick = function () { ov.remove(); };
    var rl = d.getElementById('tmw-help-reload'); if (rl) rl.onclick = function () { location.reload(); };
  }
  var isNoWallet = function (e) { return e && (e.code === 'NO_PROVIDER' || e.code === 'MOBILE_NO_PROVIDER'); };

  var prov = null, pubkey = null;
  async function connect() {
    prov = provider();
    if (!prov) {
      var e = new Error(isMobile() ? 'Open TerraMine inside your wallet app (buttons below) to connect.' : 'No Solana wallet found. Install Phantom or Solflare, then try again.');
      e.code = isMobile() ? 'MOBILE_NO_PROVIDER' : 'NO_PROVIDER'; throw e;
    }
    var res = await prov.connect();
    pubkey = (res && res.publicKey) || prov.publicKey;
    if (!pubkey) throw new Error('Your wallet did not share an address.');
    return pubkey.toString();
  }
  function address() { return pubkey ? pubkey.toString() : null; }

  function b58(bytes) {
    var A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz', n = 0n;
    for (var i = 0; i < bytes.length; i++) n = (n << 8n) | BigInt(bytes[i]);
    var s = ''; while (n > 0n) { s = A[Number(n % 58n)] + s; n /= 58n; }
    for (var j = 0; j < bytes.length && bytes[j] === 0; j++) s = '1' + s;
    return s || '1';
  }

  /* Link: prove ownership with a signature the server verifies. */
  async function link() {
    var addr = address() || await connect();
    var n = await call('link_nonce', { wallet: addr });
    if (!prov.signMessage) throw new Error('This wallet cannot sign messages. Use Phantom or Solflare.');
    var signed = await prov.signMessage(new TextEncoder().encode(n.message), 'utf8');
    var sig = signed && (signed.signature || signed);
    var sigB58 = typeof sig === 'string' ? sig : b58(new Uint8Array(sig));
    return call('link', { wallet: addr, nonce: n.nonce, signature: sigB58 });
  }
  function status(withBalances) { return call('wallets', { withBalances: withBalances !== false }); }

  /* ── building the transfer (Token-2022 aware, server blockhash) ───────── */
  var web3 = null, spl = null, _mint = null;
  async function libs() {
    if (!web3) web3 = await import('https://esm.sh/@solana/web3.js@1.95.3');
    if (!spl) spl = await import('https://esm.sh/@solana/spl-token@0.4.9');
    return { web3: web3, spl: spl };
  }
  async function mintInfo() {
    if (_mint) return _mint;
    var info = await serverRpc('getAccountInfo', [MINT, { encoding: 'jsonParsed' }]);
    var owner = info && info.value && info.value.owner;
    if (!owner) throw new Error('Could not read the Energy mint — try again in a moment.');
    var dec = info.value.data && info.value.data.parsed && info.value.data.parsed.info && info.value.data.parsed.info.decimals;
    _mint = { token2022: owner === TOKEN_2022, decimals: typeof dec === 'number' ? dec : 6 };
    return _mint;
  }
  async function payTM(amountUi, treasuryStr) {
    if (!address()) await connect();
    var l = await libs(), m = await mintInfo();
    var prog = m.token2022 ? l.spl.TOKEN_2022_PROGRAM_ID : l.spl.TOKEN_PROGRAM_ID;
    var mint = new l.web3.PublicKey(MINT), treasury = new l.web3.PublicKey(treasuryStr);
    var fromATA = await l.spl.getAssociatedTokenAddress(mint, pubkey, false, prog);
    var toATA = await l.spl.getAssociatedTokenAddress(mint, treasury, false, prog);
    var tx = new l.web3.Transaction();
    tx.add(l.spl.createAssociatedTokenAccountIdempotentInstruction(pubkey, toATA, treasury, mint, prog));
    var amount = BigInt(Math.round(Number(amountUi) * Math.pow(10, m.decimals)));
    tx.add(l.spl.createTransferCheckedInstruction(fromATA, mint, toATA, pubkey, amount, m.decimals, [], prog));
    tx.feePayer = pubkey;
    var bh = await serverRpc('getLatestBlockhash', [{ commitment: 'confirmed' }]);
    tx.recentBlockhash = bh && bh.value && bh.value.blockhash;
    if (!tx.recentBlockhash) throw new Error('Could not reach the Solana network — try again.');
    if (prov.signAndSendTransaction) { var r = await prov.signAndSendTransaction(tx); return r.signature || r; }
    var signed = await prov.signTransaction(tx);
    var raw = signed.serialize();
    var b64 = btoa(String.fromCharCode.apply(null, new Uint8Array(raw)));
    return serverRpc('sendTransaction', [b64, { encoding: 'base64', preflightCommitment: 'confirmed' }]);
  }
  /** send SOL from the connected wallet (e.g. to fund an AI agent's wallet) — the player approves it in their wallet app */
  async function sendSol(toStr, amountSol, fromAddr) {
    if (!address()) await connect();
    if (fromAddr && address() !== fromAddr) throw new Error('Your wallet app is on ' + short(address()) + '. Switch it to ' + short(fromAddr) + ' and try again.');
    var l = await libs(), to = new l.web3.PublicKey(toStr), lamports = Math.round(Number(amountSol) * 1e9);
    if (!(lamports > 0)) throw new Error('Enter an amount of SOL.');
    var tx = new l.web3.Transaction().add(l.web3.SystemProgram.transfer({ fromPubkey: pubkey, toPubkey: to, lamports: lamports }));
    tx.feePayer = pubkey; var bh = await serverRpc('getLatestBlockhash', [{ commitment: 'confirmed' }]); tx.recentBlockhash = bh && bh.value && bh.value.blockhash;
    if (!tx.recentBlockhash) throw new Error('Could not reach the Solana network — try again.');
    if (prov.signAndSendTransaction) { var r = await prov.signAndSendTransaction(tx); return r.signature || r; }
    var signed = await prov.signTransaction(tx), raw = signed.serialize(), b64 = btoa(String.fromCharCode.apply(null, new Uint8Array(raw)));
    return serverRpc('sendTransaction', [b64, { encoding: 'base64', preflightCommitment: 'confirmed' }]);
  }
  var PEND = 'tm_pending_deposit';
  async function verifyDeposit(sig, onTick, intent) {
    for (var i = 0; i < 20; i++) {
      try { var ok = await call('deposit', { signature: sig, intent: intent }); try { localStorage.removeItem(PEND); } catch (_) {} return ok; }
      catch (e) {
        if (e.status === 409) return Object.assign({ ok: true, already: true }, e.body || {});
        if (!(e.body && e.body.retry) && e.status !== 404) throw e;
        if (onTick) onTick(i);
        await new Promise(function (r) { setTimeout(r, 3000); });
      }
    }
    throw new Error('The transfer has not confirmed yet. It is not lost — it will be credited automatically the next time you open your Energy Wallet.');
  }
  async function deposit(amountUi, onTick) {
    var st = await status(false);
    var addr = address() || await connect();
    var linked = (st.wallets || []).some(function (x) { return x.wallet === addr; });
    if (!linked) await link();
    // register the deposit first — only transfers started from this button can be credited
    var it = await call('deposit_start', { amount: amountUi });
    var sig = await payTM(amountUi, st.treasury);
    try { localStorage.setItem(PEND, JSON.stringify({ sig: String(sig), intent: it.intent, at: Date.now() })); } catch (_) {}
    return Object.assign({ signature: sig }, await verifyDeposit(String(sig), onTick, it.intent));
  }
  // Pay for a real Gem Bot Mini order in Energy: quote at the live price → send from the linked wallet → the server checks it on chain
  async function quoteOrder(orderId) { return call('order_quote', { order: orderId }); }
  async function payOrder(orderId, quote, onTick) {
    var st = await status(false);
    var addr = address() || await connect();
    if (!(st.wallets || []).some(function (x) { return x.wallet === addr; })) await link();
    var q = quote || await quoteOrder(orderId);
    var sig = String(await payTM(q.amount, q.treasury || st.treasury));
    try { localStorage.setItem('tm_pending_order', JSON.stringify({ sig: sig, intent: q.intent, order: orderId, at: Date.now() })); } catch (_) {}
    for (var i = 0; i < 20; i++) {
      try { var r = await call('order_pay', { signature: sig, intent: q.intent }); try { localStorage.removeItem('tm_pending_order'); } catch (_) {} return Object.assign({ signature: sig }, r); }
      catch (e) { if (e.status === 409) return Object.assign({ ok: true, already: true, signature: sig }, e.body || {}); if (!(e.body && e.body.retry) && e.status !== 404) throw e; if (onTick) onTick(i); await new Promise(function (r2) { setTimeout(r2, 3000); }); }
    }
    throw new Error('The transfer has not confirmed yet. It is not lost — open the Gem Bot order again in a minute to finish.');
  }
  function withdraw(amount, wallet) { return call('withdraw', { amount: amount, wallet: wallet }); }
  function withdrawals() { return call('withdrawals', {}); }

  /* ── UI ──────────────────────────────────────────────────────────────── */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(n, dp) { n = Number(n) || 0; return n.toLocaleString(undefined, { maximumFractionDigits: dp == null ? 2 : dp }); }
  function short(a) { return a ? a.slice(0, 4) + '…' + a.slice(-4) : ''; }
  function coin(cls) { return '<img class="tm-coin' + (cls ? ' ' + cls : '') + '" src="' + COIN + '" alt="Energy">'; }


  /* ── Energy ledger: earned & spent in game, deposits from and withdrawals to the
     crypto wallet. Rows come from public.tm_ledger (your own rows only). ───── */
  var KIND = {
    earn: ['⛏️', 'Earned', '#7cff9b'], spend: ['🛒', 'Spent', '#ff9a9a'], deposit: ['⬇️', 'Deposit', '#7fd8ff'], withdraw: ['⬆️', 'Withdrawal', '#ffb36b'],
    convert: ['🔁', 'Conversion', '#d7b8ff'], buyback: ['🏷️', 'Buyback', '#7cff9b'], trade: ['🤝', 'Market', '#f7e3a8'], refund: ['↩️', 'Refund', '#7fd8ff'],
    admin: ['🔧', 'Admin', '#ccc'], other: ['•', 'Other', '#ccc']
  };
  var FILTERS = [['all', 'All'], ['in', 'In'], ['out', 'Out'], ['wallet', 'Wallet']];
  async function renderLedger(box, player) {
    if (!box) return;
    var c = sb(); if (!c) { box.innerHTML = '<h4>📒 Energy ledger</h4><div class="tm-muted">Sign in to see your ledger.</div>'; return; }
    var rows = [], err = null, allow = null;
    var api = w.cfgGame && w.cfgGame._api;
    try {
      if (api && player) { var lr = await api.get('/tm/ledger?userId=' + encodeURIComponent(player.userId)); if (!lr || !lr.ok) throw new Error((lr && lr.error) || 'ledger unavailable'); rows = lr.rows || []; }
      else { var r = await c.from('tm_ledger').select('at,delta,balance,kind,label,detail').order('at', { ascending: false }).limit(300); if (r.error) throw r.error; rows = r.data || []; }
    } catch (e) { err = e; }
    try { if (api && player) allow = await api.get('/tm/allowance?userId=' + encodeURIComponent(player.userId)); } catch (_) {}
    var filter = 'all';
    function inFilter(x) {
      if (filter === 'in') return x.delta > 0; if (filter === 'out') return x.delta < 0;
      if (filter === 'wallet') return /deposit|withdraw|refund/.test(x.kind); return true;
    }
    function day(t) { var d = new Date(t); return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); }
    function time(t) { return new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
    function breakdown(x) {
      var b = x.detail && x.detail.breakdown; if (!b) return '';
      var keys = Object.keys(b).filter(function (k) { return Math.abs(b[k]) >= 0.01; }).sort(function (a, z) { return Math.abs(b[z]) - Math.abs(b[a]); });
      if (!keys.length) return '';
      return '<div style="margin:3px 0 0 26px;font-size:11px;color:#cbbd9c">' + keys.map(function (k) { var v = b[k]; return '<span style="margin-right:10px;white-space:nowrap">' + esc(k) + ' <b style="color:' + (v >= 0 ? '#7cff9b' : '#ff9a9a') + '">' + (v >= 0 ? '+' : '−') + fmt(Math.abs(v)) + '</b></span>'; }).join('') + '</div>';
    }
    /* (Ryan 2026-10-15) The daily payout explained with the player's own live numbers, step by step. */
    function mathBox(A, bank) {
      var M = A.math; if (!M) return '';
      var step = function (n, txt, val, col) { return '<div style="display:flex;gap:8px;align-items:baseline;padding:4px 0;border-top:1px solid rgba(255,255,255,.06)"><span style="flex:0 0 18px;color:#889;font-weight:800">' + n + '</span><span style="flex:1">' + txt + '</span>' + (val != null ? '<b style="flex:0 0 auto;color:' + (col || '#ffd86b') + '">' + val + '</b>' : '') + '</div>'; };
      var h = '<details style="margin-top:8px;background:rgba(124,200,255,.05);border:1px solid rgba(124,200,255,.25);border-radius:9px;padding:6px 8px"' + (M.poolEmpty || A.remaining <= 0 ? ' open' : '') + '><summary style="cursor:pointer;font-weight:800;color:#9cd3ff">🧮 How today\'s payout works — your live numbers</summary><div style="font-size:12px;margin-top:4px">'
        + step('1', 'The game pays out ' + fmt(M.poolCap, 0) + ' ⚡ a day to everyone together (about 1% of the treasury a day plus half of the day\'s real revenue, so it lasts)', null)
        + step('2', '💵 Daily pay for playing today — everyone who plays gets the same (' + M.activeToday + ' players today)', fmt(M.floorPay, 0) + ' ⚡', M.floorPay > 0 ? '#7cff9b' : '#998')
        + (function () { var act = 1 + 0.1 * Math.min(7, M.activeDays) / 7; return step('3', 'Production share — your weight: ' + (M.member ? '✅' : '⬜') + ' member ×1.10 · 📅 active ' + M.activeDays + ' of 7 days ×' + act.toFixed(2) + ' · ⛏️ production ×' + Number(M.prodFactor).toFixed(2) + ' <span class="tm-muted">(√ of your mines\' ' + fmt(M.produced, 0) + ' ⚡/day vs the average producer\'s ' + fmt(M.avgProduced, 0) + ' — twice the mines earns ~1.4× more, so big players can\'t take it all; never more than your mines make, never more than 35% of the budget)</span>', fmt(M.mainPay, 0) + ' ⚡'); })()
        + step('=', 'Your share today', fmt(M.effective, 0) + ' ⚡', '#fff')
        + step('4', 'Already paid to your balance today', fmt(M.used, 0) + ' ⚡', '#7cff9b')
        + step('5', 'Shared budget used by everyone today', fmt(M.poolUsed, 0) + ' / ' + fmt(M.poolCap, 0) + ' ⚡', M.poolEmpty ? '#ff9a7a' : '#cbbd9c')
        + step('=', '<b>Still payable to you today</b>', fmt(A.remaining, 0) + ' ⚡', A.remaining > 0 ? '#7cff9b' : '#ff9a7a')
        + '<div style="margin-top:6px;padding:6px 8px;border-radius:7px;background:rgba(255,216,107,.07)">'
        + (A.remaining > 0 ? '✅ What your mines earn now goes straight to your balance, up to ' + fmt(A.remaining, 0) + ' ⚡ more today.' + (bank > 0 ? ' Banked Energy is paid first, so the Claim button below can move it over now.' : '')
            : M.poolEmpty ? '⏸️ The game\'s shared budget for today is used up, so everything you earn right now goes to your 🏦 bank. Nothing is lost.'
            : '⏸️ You\'ve reached your limit for today, so everything you earn right now goes to your 🏦 bank. Nothing is lost.')
        + ' At midnight UTC the limit resets and your bank is paid out first.</div>'
        + '<div class="tm-muted" style="font-size:11px;margin-top:6px"><b>Why is there a limit?</b> Energy is paid from the game\'s treasury. Paying it out a little each day keeps the treasury paying every player for years instead of running dry, and protects what your Energy is worth. Everyone who plays gets a small daily pay; the rest follows what your mines produce (square-root scaled, so bigger operations earn more without anyone taking over). Members and players who come back often get a little more. Lock-up Pool interest is paid when a pool matures, not from the daily budget. Withdrawals (once they open) are shared out the same way. Your mines never stop: anything above the limit is kept in your bank and paid out over the next days.</div>'
        + '</div></details>';
      return h;
    }
    function draw() {
      var sel = rows.filter(inFilter);
      var since = Date.now() - 864e5, inD = 0, outD = 0, inAll = 0, outAll = 0;
      rows.forEach(function (x) { var d = Number(x.delta) || 0; if (d > 0) inAll += d; else outAll -= d; if (new Date(x.at).getTime() >= since) { if (d > 0) inD += d; else outD -= d; } });
      var h = '<h4 style="display:flex;justify-content:space-between;align-items:center">📒 Energy ledger <span class="tm-muted" style="font-weight:400;font-size:11px">' + rows.length + ' entries</span></h4>' +
        (w.TMLedgerView ? '<button class="cfg-btn green" id="tmw-pl" style="width:100%;margin-bottom:8px">📊 Full Energy profit &amp; loss — by activity, daily chart, camp breakdown</button>' : '');
      h += '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:8px">' +
        '<div style="background:rgba(124,255,155,.08);border-radius:8px;padding:6px 8px"><div class="tm-muted" style="font-size:10px">IN · last 24 h</div><b style="color:#7cff9b">+' + fmt(inD) + '</b></div>' +
        '<div style="background:rgba(255,154,154,.08);border-radius:8px;padding:6px 8px"><div class="tm-muted" style="font-size:10px">OUT · last 24 h</div><b style="color:#ff9a9a">−' + fmt(outD) + '</b></div></div>';
      if (allow && allow.ok) {
        var pct = Math.min(100, (allow.used / Math.max(1, allow.cap)) * 100), bal = Number(allow.balance) || 0, bank = Number(allow.owed) || 0, lk = Number(allow.locked) || 0, tot = bal + bank + lk;
        var tile = function (v, l, c, t) { return '<div title="' + esc(t) + '" style="background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:9px;padding:7px 8px"><div style="font:800 15px system-ui;color:' + c + '">' + fmt(v) + ' ⚡</div>' + (w.TMUsd ? '<div style="font-size:11px;color:#8fe3a3;font-weight:700">≈' + w.TMUsd.fmt(v) + '</div>' : '') + '<div class="tm-muted" style="font-size:10.5px">' + l + '</div></div>'; };
        h += '<div style="border:1px solid rgba(255,216,107,.3);border-radius:10px;padding:8px;margin-bottom:8px;background:rgba(255,216,107,.04)">'
          + '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px">'
          + tile(bal, '✅ Available to spend', '#7cff9b', 'In your balance now: spend it, convert it or lock it.')
          + tile(bank, '🏦 Banked (paying out)', '#ffd86b', 'Mining earnings above your daily payout allowance. Nothing is lost: it moves into your available balance as each new allowance opens.')
          + tile(lk, '🔒 Locked in the pool', '#c9b8ff', 'Locked in the Lock-up Pool (Profile → Energy Lock-Up).')
          + tile(tot, 'Σ Total Energy you own', '#fff', 'Available + banked + locked.') + '</div>'
          + (w.TMUsd ? '<div class="tm-muted" style="font-size:10.5px;margin-top:4px">💲 Dollar values are what the Energy is worth when withdrawals open at a $100k market cap (≈$' + w.TMUsd.price().toPrecision(2) + ' per Energy), or today\'s price if it is higher.</div>' : '')
          + '<div style="margin-top:8px;font-size:12px">⛏️ Today\'s mining payout allowance: <b style="color:#ffd86b">' + fmt(allow.used, 0) + ' / ' + fmt(allow.cap, 0) + '</b>' + (allow.remaining > 0 ? ' · <span style="color:#7cff9b">' + fmt(allow.remaining, 0) + ' left today</span>' : ' · <span style="color:#ffb35c">used up for today</span>')
          + '<div style="height:7px;border-radius:4px;background:rgba(255,255,255,.1);overflow:hidden;margin:4px 0"><div style="height:100%;width:' + pct.toFixed(1) + '%;background:linear-gradient(90deg,#c9971c,#ffd86b)"></div></div>'
          + '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">⏱️ Next allowance opens in <b id="tmw-allow-t" data-at="' + esc(allow.resetsAt || '') + '" data-skew="' + (allow.now ? (Date.parse(allow.now) - Date.now()) : 0) + '" style="font:800 15px ui-monospace,Consolas,monospace;color:#7cc8ff">--:--:--</b><span class="tm-muted" style="font-size:11px">(midnight UTC, ' + esc(new Date(allow.resetsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })) + ' your time)</span></div>'
          + mathBox(allow, bank)
          + (bank > 0 ? '<div class="tm-muted" style="font-size:11px;margin-top:4px">🏦 ' + fmt(bank) + ' ⚡ banked' + (allow.daysToPayBank ? ' — about <b>' + allow.daysToPayBank + ' day' + (allow.daysToPayBank === 1 ? '' : 's') + '</b> of allowances to pay it all out' : '') + '. Banked Energy is paid first as each new allowance opens' + '' + '.</div>'
            + (allow.remaining > 0 ? '<button class="cfg-btn green" id="tmw-claim" style="width:100%;margin-top:6px">⚡ Move banked Energy to my balance now (up to ' + fmt(Math.min(bank, allow.remaining), 0) + ')</button>' : '') : '')
          + '</div></div>';
      }
      h += '<div style="display:flex;gap:6px;margin-bottom:6px">' + FILTERS.map(function (f) {
        return '<button class="cfg-btn' + (f[0] === filter ? ' green' : '') + '" data-f="' + f[0] + '" style="flex:1;padding:4px 0;font-size:12px">' + f[1] + '</button>'; }).join('') + '</div>';
      if (err) h += '<div class="tm-muted" style="color:#ff9a9a">Could not load the ledger: ' + esc(err.message || err) + '</div>';
      else if (!sel.length) h += '<div class="tm-muted">No entries yet.</div>';
      else {
        var lastDay = '';
        h += '<div style="max-height:340px;overflow:auto;padding-right:2px">';
        sel.slice(0, 200).forEach(function (x) {
          var dname = day(x.at); if (dname !== lastDay) { h += '<div class="tm-muted" style="font-size:10px;margin:8px 0 2px;text-transform:uppercase;letter-spacing:.5px">' + esc(dname) + '</div>'; lastDay = dname; }
          var k = KIND[x.kind] || KIND.other, d = Number(x.delta) || 0;
          var walletLink = x.detail && x.detail.tx ? ' <a target="_blank" rel="noopener" href="https://solscan.io/tx/' + esc(x.detail.tx) + '">↗</a>' : '';
          h += '<div style="padding:5px 0;border-bottom:1px solid rgba(255,255,255,.06)"><div style="display:flex;align-items:center;gap:8px;font-size:12px">' +
            '<span style="width:18px;text-align:center">' + k[0] + '</span>' +
            '<span style="flex:1;min-width:0"><span style="color:#f3e6c4">' + esc(x.label || k[1]) + '</span>' + walletLink +
            '<br><span class="tm-muted" style="font-size:10px">' + time(x.at) + ' · ' + k[1] + (x.detail && x.detail.plotId ? ' · 📍 plot ' + esc(x.detail.plotId) : '') + (x.balance != null ? ' · balance ' + fmt(x.balance) : '') + (x.detail && x.detail.backfill ? ' · from history' : '') + '</span></span>' +
            '<b style="flex:0 0 auto;color:' + (d >= 0 ? '#7cff9b' : '#ff9a9a') + '">' + (d >= 0 ? '+' : '−') + fmt(Math.abs(d)) + '</b></div>' + breakdown(x) + '</div>';
        });
        h += '</div>';
      }
      h += '<div class="tm-muted" style="font-size:10px;margin-top:6px">All time in this ledger: <span style="color:#7cff9b">+' + fmt(inAll) + '</span> · <span style="color:#ff9a9a">−' + fmt(outAll) + '</span> Energy</div>';
      box.innerHTML = h;
      Array.prototype.forEach.call(box.querySelectorAll('button[data-f]'), function (b) { b.onclick = function () { filter = b.getAttribute('data-f'); draw(); }; });
      var pl = box.querySelector('#tmw-pl'); if (pl) pl.onclick = function () { w.TMLedgerView.open('tm'); };
      var cl = box.querySelector('#tmw-claim');
      if (cl) cl.onclick = function () { cl.disabled = true; cl.textContent = 'Paying out…'; api.post('/tm/claim-banked', { userId: player.userId }).then(function (r) { toast((r && r.message) || 'Done', 'success'); try { if (w.cfgGame && w.cfgGame._refreshPlayer) w.cfgGame._refreshPlayer(); } catch (_) {} renderLedger(box, player); }).catch(function (e) { cl.disabled = false; cl.textContent = '⚡ Move banked Energy to my balance now'; toast((e && e.message) || 'Could not pay out', 'error'); }); };
      var tEl = box.querySelector('#tmw-allow-t');
      if (tEl) { clearInterval(box._tmT); var at = Date.parse(tEl.getAttribute('data-at')) || 0, skew = Number(tEl.getAttribute('data-skew')) || 0;
        var tick = function () { if (!document.body.contains(tEl)) { clearInterval(box._tmT); return; } var ms = at - (Date.now() + skew); if (ms <= 0) { tEl.textContent = 'now'; clearInterval(box._tmT); setTimeout(function () { renderLedger(box, player); }, 3000); return; } var s2 = Math.floor(ms / 1000), hh = Math.floor(s2 / 3600), mm = Math.floor(s2 % 3600 / 60), ss = s2 % 60; tEl.textContent = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss; };
        tick(); box._tmT = setInterval(tick, 1000); }
    }
    draw();
  }

  async function renderPanel(panel, opts) {
    opts = opts || {};
    var game = w.cfgGame, player = game && game.getPlayer && game.getPlayer();
    panel.innerHTML = '<div class="cfg-panel-header"><span class="cfg-panel-title">' + coin() + ' Energy Wallet</span>' +
      '<button class="cfg-close-btn" onclick="window.cfgGame._hidePanel()">&#x2715;</button></div>' +
      '<div class="cfg-panel-body" id="tmw-body"><div class="tm-muted">Loading your wallet…</div></div>';
    var body = panel.querySelector('#tmw-body');
    if (!player) { body.innerHTML = '<div class="tm-muted">Sign in to use your Energy wallet.</div>'; return; }
    if (!/^sb_/.test(String(player.userId || ''))) {
      body.innerHTML = '<div class="tm-muted">Wallet deposits and withdrawals need a TerraMine account. Sign out, then use <b>Create Account</b> with your email.</div>';
      return;
    }
    var st = null, err = null;
    try { st = await status(true); } catch (e) { err = e; }
    var inGame = st ? st.inGameTm : Number(player.arayaEnergyBalance || 0);
    var wallets = (st && st.wallets) || [];
    var connected = address();
    var mobileNoWallet = isMobile() && !hasProvider();
    var dl = deepLinks();

    var h = '';
    h += '<div style="display:flex;align-items:center;gap:12px;margin:4px 0 10px;">' + coin('lg') +
         '<div><div style="font:800 24px/1.1 system-ui;color:#ffd86b;">' + fmt(inGame) + ' Energy' + (w.TMUsd ? w.TMUsd.tag(inGame, 'font-size:15px') : '') + '</div>' +
         '<div class="tm-muted">in-game balance · earn more by mining ore in your 3D mines</div></div></div>';
    h += '<div class="tm-wallet-card" id="tmw-pool"><h4>🔒 Community Lock-up Pool</h4><div class="tm-muted">Loading…</div></div>';
    h += '<div id="cfg-lockup-w" style="margin:-4px 0 10px"></div>';   // (2026-10-20) lock your Energy right under the pool chart
    h += '<div class="tm-wallet-card" id="tmw-ledger"><h4>📒 Energy ledger — every coin in and out</h4><div class="tm-muted">Loading…</div></div>';
    if (err) h += '<div class="tm-wallet-card" style="border-color:rgba(255,120,120,.5)"><div class="tm-muted" style="color:#ff9a9a">' + esc(err.message) + '</div></div>';

    // Wallets
    h += '<div class="tm-wallet-card"><h4>🔗 Your Solana wallets</h4>';
    if (wallets.length) {
      wallets.forEach(function (x) {
        h += '<div class="tm-wallet-row" style="justify-content:space-between"><span class="tm-mono">' + esc(short(x.wallet)) + '</span>' +
             '<span style="flex:0 0 auto;color:#f7e3a8;font-weight:700">' + (x.onChainTm == null ? '—' : fmt(x.onChainTm)) + ' Energy on-chain</span></div>';
      });
    } else {
      h += '<div class="tm-muted">No wallet linked yet. Link one to deposit or cash out Energy, and to sign in with your wallet.</div>';
    }
    if (mobileNoWallet) {
      h += '<div class="tm-muted" style="margin:8px 0 6px;">On a phone, open TerraMine inside your wallet app to connect:</div>' +
           '<div class="tm-wallet-links"><a class="phantom" href="' + esc(dl.phantom) + '">Open in Phantom</a>' +
           '<a class="solflare" href="' + esc(dl.solflare) + '">Open in Solflare</a></div>' +
           '<div class="tm-muted" style="margin-top:6px"><a href="#" id="tmw-gethelp" style="color:#ffd86b">No wallet app yet? Get Phantom or Solflare →</a></div>';
    } else {
      h += '<div class="tm-wallet-row"><button class="cfg-btn green" id="tmw-link">' + (connected ? 'Link ' + esc(short(connected)) : 'Connect &amp; link wallet') + '</button></div>'
        + (!hasProvider() ? '<div class="tm-muted" style="margin-top:4px">No wallet extension found in this browser. <a href="#" id="tmw-gethelp" style="color:#ffd86b">Install Phantom or Solflare →</a></div>' : '');
    }
    h += '</div>';

    // Deposit
    h += '<div class="tm-wallet-card"><h4>⬇️ Deposit Energy</h4>' +
         '<div class="tm-muted">Sends Energy from your linked wallet to the TerraMine treasury. It is credited to your in-game balance as soon as the network confirms it.</div>' +
         '<div class="tm-wallet-row"><input class="cfg-input" id="tmw-dep-amt" type="number" min="1" step="any" placeholder="Energy amount" style="margin:0">' +
         '<button class="cfg-btn green" id="tmw-dep" ' + (mobileNoWallet ? 'disabled' : '') + '>Deposit</button></div>' +
         '<div class="tm-muted" style="margin-top:4px">Only deposits made with this button are credited — never send Energy to the treasury any other way.</div>' +
         '<div class="tm-muted" id="tmw-dep-parity" style="margin-top:4px"></div>' +
         '<div class="tm-muted" id="tmw-dep-msg" style="margin-top:6px"></div></div>';

    // Cash out (gated by market cap, daily limit grows with level + market-cap milestones, fee)
    h += '<div class="tm-wallet-card"><h4>⬆️ Cash out Energy</h4>' +
         '<div style="margin:4px 0 8px;padding:8px 10px;border-radius:8px;background:rgba(124,200,255,.07);border:1px solid rgba(124,200,255,.3);font-size:12px;color:#cfe7ff;line-height:1.45">🪪 <b>Verification required before any withdrawal:</b> to keep it one account per person, your email and your identity (a photo ID check) must be verified before your first cash-out. Accounts that fail verification or turn out to be duplicates cannot withdraw.</div>' +
         '<div id="tmw-co-status" class="tm-muted">Checking cash-out limits…</div>' +
         '<div class="tm-wallet-row"><select class="cfg-input" id="tmw-wd-wallet" style="margin:0">' +
         (wallets.length ? wallets.map(function (x) { return '<option value="' + esc(x.wallet) + '">' + esc(short(x.wallet)) + '</option>'; }).join('') : '<option value="">Link a wallet first</option>') +
         '</select></div><div class="tm-wallet-row"><input class="cfg-input" id="tmw-wd-amt" type="number" min="1" step="any" placeholder="Energy amount" style="margin:0">' +
         '<button class="cfg-btn" id="tmw-wd" disabled>Cash out</button></div>' +
         '<div class="tm-muted" id="tmw-wd-preview"></div>' +
         '<div class="tm-muted" id="tmw-wd-msg"></div><div id="tmw-wd-list" style="margin-top:6px"></div></div>';

    // Convert + trade
    h += '<div class="tm-wallet-card"><h4>🔁 Convert &amp; trade</h4>' +
         '<div class="tm-wallet-row"><button class="cfg-btn" id="tmw-convert">Convert Energy → 💰 Gold</button></div>' +
         '<div class="tm-wallet-row"><a class="cfg-btn" style="text-align:center;text-decoration:none" target="_blank" rel="noopener" href="https://pump.fun/coin/' + MINT + '">' + coin() + ' Buy / sell Energy on pump.fun ↗</a></div>' +
         '<div class="tm-muted">Token: <span class="tm-mono">' + MINT + '</span></div>' +
         '<div class="tm-wallet-row"><a class="cfg-btn" style="text-align:center;text-decoration:none" target="_blank" rel="noopener" href="./tokenomics.html">📜 How Energy works — Tokenomics</a></div></div>';
    body.innerHTML = h;
    try { renderLedger(body.querySelector('#tmw-ledger'), player); } catch (_) {}
    try { if (w.TMLockPool) w.TMLockPool.render(body.querySelector('#tmw-pool')); else { var pe = body.querySelector('#tmw-pool'); if (pe) pe.style.display = 'none'; } } catch (_) {}
    try { if (w.cfgGame && w.cfgGame._loadLockup) w.cfgGame._loadLockup(); } catch (_) {}

    var $ = function (id) { return body.querySelector('#' + id); };
    var rerender = function () { renderPanel(panel, opts); };
    var gh = $('tmw-gethelp'); if (gh) gh.onclick = function (e) { e.preventDefault(); help(); };
    var lk = $('tmw-link');
    if (lk) lk.onclick = async function () {
      lk.disabled = true; lk.textContent = 'Check your wallet…';
      try { await link(); toast('Wallet linked ✔', 'success'); rerender(); }
      catch (e) { if (isNoWallet(e)) help(); else toast(e.message || String(e), 'error'); lk.disabled = false; lk.textContent = 'Connect & link wallet'; }
    };
    // floor parity: in the game 1 Energy is always worth at least the floor in gold; while Energy trades below that,
    // deposits are credited at their market value (so cheap market Energy can't undercut gold packs)
    try { if (w.cfgGame && w.cfgGame._api) w.cfgGame._api.get('/economy/public').then(function (e) {
      var el = $('tmw-dep-parity'); if (!el || !e) return; var dp = Number(e.depositParity), fl = Number(e.minGoldPerTm) || 10;
      if (dp > 0 && dp < 1) el.innerHTML = '⚖️ In the game, 1 Energy is always worth at least <b>' + fl + ' gold</b>. While Energy trades below that on the market, deposits are credited at their market value: <b>1 Energy deposited = ' + (dp < 0.001 ? dp.toPrecision(3) : dp.toFixed(4)) + ' in-game Energy</b> right now. It becomes 1:1 once Energy\'s price reaches the floor.';
      else el.textContent = 'Deposits are credited 1:1.';
    }).catch(function () {}); } catch (_) {}
    $('tmw-dep').onclick = async function () {
      var a = Number($('tmw-dep-amt').value); var msg = $('tmw-dep-msg');
      if (!(a > 0)) { msg.textContent = 'Enter how much Energy to deposit.'; return; }
      this.disabled = true; msg.textContent = 'Approve the transfer in your wallet…';
      try {
        var r = await deposit(a, function (i) { msg.textContent = 'Waiting for the network to confirm… (' + (i + 1) + ')'; });
        msg.innerHTML = '✅ Deposited ' + fmt(r.tokens || a) + ' Energy' + (r.parity != null && r.parity < 1 ? ' → credited ' + fmt(r.credited) + ' in-game Energy (market value)' : '');
        refreshGameBalance(); setTimeout(rerender, 1200);
      } catch (e) { if (isNoWallet(e)) { msg.textContent = ''; help('To deposit, connect a Solana wallet first.'); } else msg.textContent = '✗ ' + (e.message || e); this.disabled = false; }
    };
    // a deposit that hadn't confirmed when the wallet was closed finishes automatically here
    (function () { var pd = null; try { pd = JSON.parse(localStorage.getItem(PEND) || 'null'); } catch (_) {} if (!pd || !pd.sig || !pd.intent || Date.now() - pd.at > 2 * 3600 * 1000) return;
      var msg = $('tmw-dep-msg'); msg.textContent = 'Finishing your last deposit…';
      verifyDeposit(pd.sig, null, pd.intent).then(function (r) { msg.innerHTML = r.already ? '✅ Your last deposit is credited.' : '✅ Credited ' + fmt(r.credited || r.tokens) + ' Energy'; refreshGameBalance(); }).catch(function (e) { msg.textContent = '⏳ ' + (e.message || e); }); })();
    var co = null;
    function preview() {
      var a = Number($('tmw-wd-amt').value), pv = $('tmw-wd-preview');
      if (!co || !(a > 0)) { pv.textContent = ''; return; }
      // in-game Energy keeps its floor value: it cashes out as in-game Energy ÷ parity real tokens (Energy you held before Oct 9 cashes out 1:1)
      var par = Number(co.withdrawParity) || 1, leg = Math.min(a, Number(co.legacyTm) || 0), real = leg + (a - leg) / par;
      var fee = real * (co.feePct || 0) / 100, usd = real * (co.priceUsd || 0);
      pv.innerHTML = 'You receive <b style="color:#ffd86b">' + fmt(real - fee, 4) + ' Energy</b> on-chain (fee ' + fmt(fee, 4) + ' Energy · ' + fmt(co.feePct) + '%) · ≈ $' + fmt(usd, 2) + (par < 1 ? ' <span style="opacity:.75">(1 in-game Energy = ' + fmt(1 / par, 0) + ' Energy on-chain while Energy trades below its 10-gold floor)</span>' : '') +
        (usd > (co.remainingUsd || 0) ? ' <span style="color:#ff9a9a">— over today\'s limit</span>' : '');
    }
    $('tmw-wd-amt').oninput = preview;
    $('tmw-wd').onclick = async function () {
      var a = Number($('tmw-wd-amt').value), wal = $('tmw-wd-wallet').value, msg = $('tmw-wd-msg');
      if (!(a > 0) || !wal) { msg.textContent = 'Choose a wallet and an amount.'; return; }
      var par = co ? Number(co.withdrawParity) || 1 : 1, leg = co ? Math.min(a, Number(co.legacyTm) || 0) : a, real = leg + (a - leg) / par, fee = co ? real * (co.feePct || 0) / 100 : 0;
      if (!w.confirm('Cash out ' + fmt(a) + ' in-game Energy to ' + short(wal) + '?\n\nYou receive ' + fmt(real - fee, 4) + ' Energy on-chain after the ' + fmt(co ? co.feePct : 0) + '% cash-out fee.\nThe Energy leaves your in-game balance now and is sent after review.')) return;
      try { await withdraw(a, wal); msg.textContent = '✅ Requested — you will see it below.'; refreshGameBalance(); setTimeout(rerender, 800); }
      catch (e) { msg.textContent = '✗ ' + (e.message || e); }
    };
    call('cashout_status', {}).then(function (c) {
      co = c; var el = $('tmw-co-status'); if (!el) return;
      var usd = function (n) { return '$' + fmt(n, 0); };
      // ⚡ investor tier: depositing ARAYA Energy raises your daily cash-out limit (×1.5 → ×5)
      var I = c.investor || null, IT = I && I.tier, IN = I && I.next;
      var invHtml = '<div style="margin-top:8px;padding:7px 9px;border-radius:9px;background:rgba(124,255,155,.07);border:1px solid rgba(124,255,155,.25);font-size:11.5px">'
        + (IT ? '<b>' + esc(IT.icon || '') + ' ' + esc(IT.name) + '</b> — your cash-out limit is <b style="color:#7cff9b">×' + fmt(IT.mult) + '</b> for backing the game with ARAYA Energy ($' + fmt(I.supportUsd, 2) + ' of support).'
              : '💡 <b>Investor bonus:</b> buy ARAYA Energy and deposit it here to earn an investor badge and a <b>higher daily cash-out limit</b> (×1.5 to ×5) when cash-outs open.')
        + (IN ? ' Next: <b>' + esc(IN.icon || '') + ' ' + esc(IN.name) + '</b> at $' + fmt(IN.usd, 0) + ' (×' + fmt(IN.mult) + ')' + (I ? ' — $' + fmt(Math.max(0, IN.usd - (I.supportUsd || 0)), 2) + ' to go' : '') + '.' : '')
        + (I && Number(I.earlyWeight) > 1 ? ' Deposits made before the $' + fmt((c.gateMcapUsd || 100000) / 1000, 0) + 'k goal count ×' + fmt(I.earlyWeight) + '; cash-outs count against your support.' : '')
        + (function () { var H = I && I.holder; if (!H) return ''; var HT = H.tier, HN = H.next;
            return '<br>🤝 ' + (HT ? '<b>' + esc(HT.icon || '') + ' ' + esc(HT.name) + '</b> ×' + fmt(HT.mult) + ' for holding $' + fmt(H.heldUsd, 2) + ' of Energy in your linked wallet.' : '<b>Holder bonus:</b> keep ARAYA Energy in your linked wallet for ' + (H.holdDays || 7) + ' days (the lowest balance counts) for up to ×2 more.')
              + (HN ? ' Next: ' + esc(HN.icon || '') + ' ' + esc(HN.name) + ' at $' + fmt(HN.usd, 0) + '.' : '') + (Number(I.mult) > 1 ? ' Your cash-out multiplier: <b>×' + fmt(I.mult) + '</b>.' : ''); })()
        + '</div>';
      if (c.paused) {
        el.innerHTML = '⏸ Cash-outs are paused automatically to protect the Energy price' + (c.pauseReason ? ' (' + esc(c.pauseReason) + ')' : '') + '. They reopen by themselves when the market settles — your Energy is safe in the game.';
        return;
      }
      if (!c.unlocked) {
        var pct = Math.max(0, Math.min(100, (Number(c.mcapUsd) || 0) / (Number(c.gateMcapUsd) || 1) * 100));
        el.innerHTML = '🔒 Cash-outs open when Energy reaches a <b>' + usd(c.gateMcapUsd) + '</b> market cap. Until then, your Energy keeps working in the game — convert it to gold, buy land, upgrade tools.' +
          '<div style="margin:8px 0 2px;height:8px;border-radius:6px;background:rgba(255,255,255,.1);overflow:hidden"><div style="height:100%;width:' + pct.toFixed(1) + '%;background:linear-gradient(90deg,#c9971c,#ffd86b)"></div></div>' +
          '<div style="font-size:11px">Market cap now: ' + usd(c.mcapUsd) + ' · ' + (pct < 10 ? pct.toFixed(1) : pct.toFixed(0)) + '% of the way' + (c.marketSource ? ' <span style="opacity:.6">(' + c.marketSource + ')</span>' : '') + '</div>' + invHtml;
        return;
      }
      el.innerHTML = 'Daily limit <b style="color:#ffd86b">' + usd(c.dailyLimitUsd) + '</b> · used today ' + usd(c.usedTodayUsd) + ' · left <b>' + usd(c.remainingUsd) + '</b><br>' +
        '<span style="font-size:11px">Level ' + c.level + ' base ' + usd(c.baseDailyUsd) + ' × market-cap tier ' + c.mcapMultiplier + (c.member ? ' × member ' + c.memberMultiplier : '') + (Number(c.investorMultiplier) > 1 ? ' × investor ' + c.investorMultiplier : '') +
        ' · fee ' + fmt(c.feePct) + '% · min ' + fmt(c.minTm, 0) + ' Energy · 1 Energy ≈ $' + fmt(c.priceUsd, 8) + '. Limits grow as you level up and as Energy hits market-cap milestones; fees and the game-wide ceiling adjust automatically with the market.</span>' + invHtml;
      var btn = $('tmw-wd'); if (btn && wallets.length && c.remainingUsd > 0) btn.disabled = false;
      $('tmw-wd-amt').min = c.minTm; preview();
    }).catch(function (e) { var el = $('tmw-co-status'); if (el) el.textContent = 'Could not load cash-out limits: ' + (e.message || e); });
    $('tmw-convert').onclick = function () { if (w.cfgGame && w.cfgGame._convertEnergyToGold) w.cfgGame._convertEnergyToGold(); };
    try {
      var wl = await withdrawals();
      var box = $('tmw-wd-list');
      if (box && wl.rows && wl.rows.length) {
        box.innerHTML = wl.rows.slice(0, 6).map(function (r) {
          var col = { pending: '#ffd86b', sending: '#7fd8ff', paid: '#7cff9b', rejected: '#ff9a9a' }[r.status] || '#ccc';
          return '<div class="tm-wallet-row" style="justify-content:space-between;font-size:12px"><span>' + fmt(r.net != null ? r.net : r.amount) + ' Energy → ' + esc(short(r.wallet)) + '</span>' +
                 '<span style="flex:0 0 auto;color:' + col + ';font-weight:700">' + esc(r.status) +
                 (r.tx_sig ? ' <a target="_blank" rel="noopener" href="https://solscan.io/tx/' + esc(r.tx_sig) + '">↗</a>' : '') + '</span></div>';
        }).join('');
      }
    } catch (_) {}
  }
  function toast(m, t) { try { if (w.cfgGame && w.cfgGame._toast) w.cfgGame._toast(m, t); else console.log(m); } catch (_) {} }
  function refreshGameBalance() { try { if (w.cfgGame && w.cfgGame._refreshTmBalance) w.cfgGame._refreshTmBalance(); } catch (_) {} }

  w.TMWallet = {
    mint: MINT, connect: connect, link: link, status: status, deposit: deposit, verifyDeposit: verifyDeposit,
    withdraw: withdraw, withdrawals: withdrawals, payTM: payTM, sendSol: sendSol, quoteOrder: quoteOrder, payOrder: payOrder, address: address,
    isMobile: isMobile, hasProvider: hasProvider, deepLinks: deepLinks, call: call, renderPanel: renderPanel, renderLedger: renderLedger, help: help
  };
})(window, document);
