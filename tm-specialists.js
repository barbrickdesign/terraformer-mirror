/* 🤖 The Specialists' Guild (Ryan 2026-10-27) — The Agency's specialists as helpers in the game.
   TMSpecialists.open(): who is on duty and what they are doing, and the help desk.
     • Without a key: the built-in, automated help desk answers from the game guide.
     • 🔑 With the player's OWN AI key (Anthropic / OpenAI / OpenRouter — tm-ai.js): chat with any of the 247 specialists,
       grounded in the game guide. The key stays in this browser and goes straight to the player's AI provider.
   Server: game-api specialists.js (/specialists, /specialists/roster, /specialists/context, /specialists/ask). */
(function (w, d) {
  'use strict';
  if (w.TMSpecialists) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function api() { return w.cfgGame && w.cfgGame._api; }
  function uid() { var p = w.cfgGame && w.cfgGame.getPlayer && w.cfgGame.getPlayer(); return p && p.userId; }
  function loadAI() { return w.TMAI ? Promise.resolve(w.TMAI) : new Promise(function (ok, no) { var sc = d.createElement('script'); sc.src = './tm-ai.js?v=' + (w.CFG_BUILD || Date.now()); sc.onload = function () { ok(w.TMAI); }; sc.onerror = no; d.head.appendChild(sc); }); }
  var HC = { healthy: ['#7cff9b', 'All systems running'], degraded: ['#ffd86b', 'Running — a little slow'], down: ['#ff8f8f', 'Trouble — the team has been alerted'], unknown: ['#9fb0c8', 'Checking…'] };
  var S = { roster: null, chat: [], who: null };
  var CSS = '#tmsp{position:fixed;inset:0;z-index:100600;background:rgba(4,8,16,.86);display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:max(10px,env(safe-area-inset-top)) 8px 30px;font-family:system-ui,sans-serif}'
    + '#tmsp .bx{background:#101826;border:1px solid #2c4060;border-radius:14px;max-width:700px;width:100%;color:#e6edf6;padding:14px}#tmsp h2{margin:0;font-size:19px;color:#ffd86b}#tmsp .m{color:#9fb0c8;font-size:12px}'
    + '#tmsp .ag{display:flex;gap:8px;align-items:flex-start;padding:7px;border-radius:10px;background:#0c1320;margin-top:6px}#tmsp button{cursor:pointer;border:0;border-radius:10px;padding:8px 12px;font-weight:700;background:#2f6fd0;color:#fff}#tmsp button.alt{background:#2a3446}#tmsp button.go{background:#2f9a5a}'
    + '#tmsp input,#tmsp select{background:#0a101b;color:#e6edf6;border:1px solid #2c4060;border-radius:8px;padding:8px;font:14px system-ui;box-sizing:border-box}#tmsp .ans{margin-top:8px;padding:10px;border-radius:10px;background:#132036;border-left:3px solid #8cf;font-size:14px;line-height:1.45;white-space:pre-wrap}'
    + '#tmsp .me{margin-top:8px;padding:8px 10px;border-radius:10px;background:#1f2b44;font-size:14px;margin-left:30px}#tmsp details{background:#0c1320;border:1px solid #2a3a55;border-radius:10px;padding:8px;margin-top:10px}#tmsp summary{cursor:pointer;font-weight:700}';
  function css() { if (d.getElementById('tmsp-css')) return; var s = d.createElement('style'); s.id = 'tmsp-css'; s.textContent = CSS; d.head.appendChild(s); }
  function close() { var o = d.getElementById('tmsp'); if (o) o.remove(); }

  function keyPanel(AI) {
    var c = AI.get(), P = AI.PROVIDERS;
    return '<details' + (c ? '' : ' open') + ' id="tmsp-keyd"><summary>🔑 My AI key ' + (c ? '<span class="m" style="font-weight:400">· ' + esc(P[c.provider].name) + ' · ' + esc(c.model) + ' · ' + esc(c.masked) + (c.remember ? ' · remembered on this device' : ' · this tab only') + '</span>' : '<span class="m" style="font-weight:400">· optional — chat with any specialist using your own AI account</span>') + '</summary>'
      + '<div class="m" style="margin:6px 0">Your key stays in <b>this browser</b> and is sent only to the AI company you pick — never to TerraFormer. Usage is billed to your account by that company. Don\'t use a key you share with others, and remove it on shared computers.</div>'
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><select id="tmsp-prov">' + Object.keys(P).map(function (k) { return '<option value="' + k + '"' + (c && c.provider === k ? ' selected' : '') + '>' + esc(P[k].name) + '</option>'; }).join('') + '</select>'
      + '<input id="tmsp-model" placeholder="model" value="' + esc(c ? c.model : P.anthropic.model) + '"><input id="tmsp-key" type="password" autocomplete="off" placeholder="' + (c ? 'key saved — paste a new one to replace' : 'paste your API key') + '" style="grid-column:1/-1"></div>'
      + '<label class="m" style="display:block;margin:6px 0"><input type="checkbox" id="tmsp-rem"' + (c && c.remember ? ' checked' : '') + '> Remember on this device</label>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="go" id="tmsp-save">Save</button><button class="alt" id="tmsp-test">Test</button>' + (c ? '<button class="alt" id="tmsp-forget">Forget key</button>' : '') + '<a class="m" id="tmsp-get" target="_blank" rel="noopener" style="align-self:center;color:#8cf" href="' + esc(P[(c && c.provider) || 'anthropic'].url) + '">Get a key ↗</a></div><div id="tmsp-kmsg" class="m" style="margin-top:6px"></div></details>';
  }
  function bindKey(ov, AI) {
    var prov = ov.querySelector('#tmsp-prov'), model = ov.querySelector('#tmsp-model'), msg = ov.querySelector('#tmsp-kmsg');
    prov.onchange = function () { var p = AI.PROVIDERS[prov.value]; model.value = p.model; ov.querySelector('#tmsp-key').placeholder = p.keyHint; ov.querySelector('#tmsp-get').href = p.url; };
    ov.querySelector('#tmsp-save').onclick = function () { try { AI.set({ provider: prov.value, model: model.value, key: ov.querySelector('#tmsp-key').value }, ov.querySelector('#tmsp-rem').checked); render(ov); } catch (e) { msg.innerHTML = '<span style="color:#f99">' + esc(e.message) + '</span>'; } };
    ov.querySelector('#tmsp-test').onclick = function () { msg.textContent = 'Testing…'; AI.ask('Reply with exactly: ready', [{ role: 'user', content: 'Are you there?' }], { maxTokens: 10 }).then(function (t) { msg.innerHTML = '<span style="color:#7cff9b">✔ Your AI key works (' + esc(t.slice(0, 40)) + ').</span>'; }).catch(function (e) { msg.innerHTML = '<span style="color:#f99">' + esc(e.message) + '</span>'; }); };
    var f = ov.querySelector('#tmsp-forget'); if (f) f.onclick = function () { AI.clear(); S.chat = []; render(ov); };
  }
  function pickHtml() {
    var R = S.roster || [], divs = {}; R.forEach(function (s) { (divs[s.div] = divs[s.div] || []).push(s); });
    return '<select id="tmsp-who" style="width:100%;margin-top:6px"><option value="">🤖 Pick the best specialist for my question</option>' + Object.keys(divs).sort().map(function (k) { return '<optgroup label="' + esc(k) + '">' + divs[k].map(function (s) { return '<option value="' + s.id + '"' + (S.who === s.id ? ' selected' : '') + '>' + esc(s.icon + ' ' + s.name) + '</option>'; }).join('') + '</optgroup>'; }).join('') + '</select>';
  }
  function bestFor(q) {
    var R = S.roster || [], t = q.toLowerCase(), pick = function (re) { return R.filter(function (s) { return re.test(s.name); })[0]; };
    return (/gem|cut|facet|lapidar|mineral|crystal/.test(t) && pick(/Game Designer/)) || (/quest|forge|plan|proposal|bid/.test(t) && pick(/Proposal Strategist|Technical Writer/)) || (/price|market|gold|energy|trade|sell|buy/.test(t) && pick(/Financial Analyst|Pricing Analyst/))
      || (/bug|error|broken|crash|load/.test(t) && pick(/Support Responder|SRE/)) || pick(/Customer|Support/) || R[0];
  }
  function chatHtml(AI) {
    var on = AI && AI.configured();
    return '<div style="margin-top:12px;font-weight:700">💬 Ask a specialist ' + (on ? '<span class="m" style="font-weight:400">· live chat with your AI key</span>' : '<span class="m" style="font-weight:400">· built-in help desk (add a key above for live chat with any specialist)</span>') + '</div>'
      + (on ? pickHtml() : '')
      + '<div id="tmsp-log">' + S.chat.map(function (m) { return m.role === 'user' ? '<div class="me">' + esc(m.content) + '</div>' : '<div class="ans"><div class="m">' + esc(m.by || '') + (m.byAI ? ' · ✨ your AI key' : ' · 🤖 automated helper') + '</div>' + esc(m.content) + '</div>'; }).join('') + '</div>'
      + '<div style="display:flex;gap:6px;margin-top:8px"><input id="tmsp-q" style="flex:1" placeholder="e.g. How do I cut a better gem?  ·  How should I plan this quest?" maxlength="600"><button id="tmsp-go">Ask</button></div>'
      + (S.chat.length ? '<div style="margin-top:4px"><button class="alt" id="tmsp-clear" style="padding:4px 9px;font-size:12px">New conversation</button></div>' : '');
  }
  function bindChat(ov, AI) {
    var inp = ov.querySelector('#tmsp-q'), who = ov.querySelector('#tmsp-who');
    if (who) who.onchange = function () { S.who = who.value || null; };
    var go = function () {
      var q = inp.value.trim(); if (!q) return; inp.value = ''; S.chat.push({ role: 'user', content: q }); render(ov, true);
      var done = function (text, by, byAI) { S.chat.push({ role: 'assistant', content: text, by: by, byAI: byAI }); render(ov, true); };
      var fail = function (e) { S.chat.push({ role: 'assistant', content: '⚠️ ' + e.message, by: 'Guild', byAI: false }); render(ov, true); };
      if (AI && AI.configured()) {
        var sp = (S.who && (S.roster || []).filter(function (s) { return s.id === S.who; })[0]) || bestFor(q) || {};
        api().get('/specialists/context?q=' + encodeURIComponent(q)).catch(function () { return {}; }).then(function (ctx) {
          var extra = 'About the game: ' + (ctx.world || '') + ((ctx.guide || []).length ? '\nFrom the official game guide (trust this over guesses):\n' + ctx.guide.map(function (g) { return 'Q: ' + g.q + '\nA: ' + g.a; }).join('\n') : '');
          var hist = S.chat.filter(function (m) { return m.role === 'user' || m.byAI; }).slice(-10).map(function (m) { return { role: m.role, content: m.content }; });
          return AI.ask(AI.persona(sp, extra), hist, { maxTokens: 700 }).then(function (t) { done(t || '(no answer)', (sp.icon || '🤖') + ' ' + (sp.name || 'Specialist'), true); });
        }).catch(fail);
      } else {
        api().post('/specialists/ask', { userId: uid(), question: q }).then(function (x) { if (!x || !x.ok) throw new Error((x && x.error) || 'No answer'); done(x.answer, x.by ? x.by.icon + ' ' + x.by.name : 'Guild', false); }).catch(fail);
      }
    };
    ov.querySelector('#tmsp-go').onclick = go; inp.onkeydown = function (e) { if (e.key === 'Enter') go(); };
    var cl = ov.querySelector('#tmsp-clear'); if (cl) cl.onclick = function () { S.chat = []; render(ov); };
    var log = ov.querySelector('#tmsp-log'); if (log && log.lastChild) log.lastChild.scrollIntoView({ block: 'nearest' });
  }
  function render(ov, keepFocus) {
    var r = S.guild || {}, h = HC[r.status] || HC.unknown, AI = w.TMAI;
    ov.innerHTML = '<div class="bx"><div style="display:flex;align-items:center;gap:8px"><h2 style="flex:1">🤖 The Specialists\' Guild</h2><button class="alt" id="tmsp-x">✕</button></div>'
      + '<div class="m" style="margin:6px 0">' + (r.total || 247) + ' specialists keep the frontier running: watching the servers, fixing broken records, guarding against cheats and writing tips for quest crews. <i>The Guild\'s own helpers are automated, not players.</i></div>'
      + '<div style="font-weight:700;color:' + h[0] + '">● ' + h[1] + '</div>'
      + (AI ? keyPanel(AI) : '') + chatHtml(AI)
      + '<div style="margin-top:12px;font-weight:700">On duty now (' + (r.onDuty || 0) + ')</div>'
      + (r.agents || []).slice(0, 12).map(function (x) { return '<div class="ag"><div style="font-size:20px">' + esc(x.icon) + '</div><div style="flex:1"><b>' + esc(x.name) + '</b> <span class="m">· ' + esc(x.div) + ' · ' + esc(x.dutyName) + '</span><div style="font-size:13px">' + esc(x.task) + '</div></div></div>'; }).join('') + '</div>';
    ov.querySelector('#tmsp-x').onclick = close; if (AI) bindKey(ov, AI); bindChat(ov, AI);
    if (keepFocus) { var i = ov.querySelector('#tmsp-q'); if (i) i.focus(); }
  }
  function open() {
    css(); close(); var ov = d.createElement('div'); ov.id = 'tmsp'; ov.innerHTML = '<div class="bx">Finding the specialists…</div>'; ov.addEventListener('click', function (e) { if (e.target === ov) close(); }); d.body.appendChild(ov);
    var a = api(); if (!a) { ov.innerHTML = '<div class="bx">Sign in to visit the Guild. <button class="alt" id="tmsp-x">Close</button></div>'; ov.querySelector('#tmsp-x').onclick = close; return; }
    Promise.all([a.get('/specialists'), S.roster ? Promise.resolve({ specialists: S.roster }) : a.get('/specialists/roster').catch(function () { return { specialists: [] }; }), loadAI().catch(function () { return null; })])
      .then(function (x) { S.guild = x[0]; S.roster = x[1].specialists || []; render(ov); })
      .catch(function (e) { ov.innerHTML = '<div class="bx">' + esc(e.message) + ' <button class="alt" id="tmsp-x">Close</button></div>'; ov.querySelector('#tmsp-x').onclick = close; });
  }
  w.TMSpecialists = { open: open, close: close, loadAI: loadAI };
})(window, document);
