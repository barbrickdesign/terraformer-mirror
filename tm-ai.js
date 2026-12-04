/* 🔑 TMAI (Ryan 2026-10-27) — bring-your-own-key AI for the Specialists' Guild.
   A player may add their OWN API key (Anthropic Claude, OpenAI, or OpenRouter). The key stays in this browser only —
   it is sent straight to the player's AI provider and NEVER to TerraFormer's servers. "Remember on this device" keeps it
   in localStorage; otherwise it lives only until the tab closes. Usage is billed by the provider to the player's key.
   TMAI.configured() · TMAI.get() · TMAI.set(cfg, remember) · TMAI.clear() · TMAI.ask(system, messages, opts) → Promise<text>
   TMAI.persona(specialist, extra) → a system prompt for one of the Agency specialists. */
(function (w) {
  'use strict';
  if (w.TMAI) return;
  var LS = 'tmAiKey.v1', mem = null;
  var PROVIDERS = {
    anthropic: { name: 'Anthropic (Claude)', model: 'claude-haiku-5-5', keyHint: 'sk-ant-…', url: 'https://console.anthropic.com/settings/keys' },
    openai: { name: 'OpenAI', model: 'gpt-4.1-mini', keyHint: 'sk-…', url: 'https://platform.openai.com/api-keys' },
    openrouter: { name: 'OpenRouter (many models)', model: 'openrouter/auto', keyHint: 'sk-or-…', url: 'https://openrouter.ai/keys' },
  };
  function read() { if (mem) return mem; try { var s = w.localStorage.getItem(LS); if (s) { mem = JSON.parse(s); mem.remember = true; } } catch (_) {} return mem; }
  function get() { var c = read(); return c ? { provider: c.provider, model: c.model, remember: !!c.remember, masked: c.key ? c.key.slice(0, 6) + '…' + c.key.slice(-4) : '' } : null; }
  function set(cfg, remember) {
    var p = PROVIDERS[cfg.provider] ? cfg.provider : 'anthropic', key = String(cfg.key || '').trim();
    if (!key && mem && mem.provider === p) key = mem.key;   // changing only the model
    if (!/^[A-Za-z0-9_\-.]{20,300}$/.test(key)) throw new Error('That does not look like an API key.');
    mem = { provider: p, key: key, model: String(cfg.model || PROVIDERS[p].model).trim().slice(0, 120) || PROVIDERS[p].model, remember: !!remember };
    try { if (remember) w.localStorage.setItem(LS, JSON.stringify({ provider: mem.provider, key: mem.key, model: mem.model })); else w.localStorage.removeItem(LS); } catch (_) {}
    return get();
  }
  function clear() { mem = null; try { w.localStorage.removeItem(LS); } catch (_) {} }
  function configured() { return !!(read() && read().key); }
  async function ask(system, messages, opts) {
    var c = read(); if (!c || !c.key) throw new Error('Add your API key first (🔑 My AI key).');
    opts = opts || {}; var max = Math.min(1500, opts.maxTokens || 600), r, j;
    try {
      if (c.provider === 'anthropic') {
        r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': c.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
          body: JSON.stringify({ model: c.model, max_tokens: max, system: system, messages: messages }) });
        j = await r.json().catch(function () { return {}; });
        if (!r.ok) throw new Error((j.error && j.error.message) || ('Anthropic error ' + r.status));
        return (j.content || []).filter(function (x) { return x.type === 'text'; }).map(function (x) { return x.text; }).join('\n').trim();
      }
      var url = c.provider === 'openrouter' ? 'https://openrouter.ai/api/v1/chat/completions' : 'https://api.openai.com/v1/chat/completions';
      var h = { 'content-type': 'application/json', Authorization: 'Bearer ' + c.key }; if (c.provider === 'openrouter') { h['HTTP-Referer'] = w.location.origin; h['X-Title'] = 'TerraFormer'; }
      r = await fetch(url, { method: 'POST', headers: h, body: JSON.stringify({ model: c.model, max_tokens: max, messages: [{ role: 'system', content: system }].concat(messages) }) });
      j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error((j.error && (j.error.message || j.error)) || ('AI provider error ' + r.status));
      return String((((j.choices || [])[0] || {}).message || {}).content || '').trim();
    } catch (e) { if (/Failed to fetch|NetworkError/i.test(String(e && e.message))) throw new Error('Could not reach the AI provider (network or browser blocked it).'); throw e; }
  }
  function persona(sp, extra) {
    sp = sp || {};
    return 'You are ' + (sp.name || 'a specialist') + ', a specialist from the ' + (sp.div || 'Specialized') + ' division of the Specialists\' Guild in the online game TerraFormer'
      + (sp.spec ? ' (your expertise: ' + sp.spec + ')' : '') + '. You help one player, inside the game. Speak as yourself, warm and concise: a few short paragraphs or a short list, no more than about 180 words unless asked. '
      + 'Stay practical and honest: if you are not sure how something works in the game, say so and suggest the in-game help (Profile → 📖 Tutorial & help) or a bug report. '
      + 'Never ask for passwords, keys, wallet seeds or personal data, and never help anyone cheat, exploit bugs, or harm other players.'
      + (extra ? '\n\n' + extra : '');
  }
  w.TMAI = { PROVIDERS: PROVIDERS, get: get, set: set, clear: clear, configured: configured, ask: ask, persona: persona };
})(window);
