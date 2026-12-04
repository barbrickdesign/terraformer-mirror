/* ⚡ tm-rt.js — Realtime push in the browser (Ryan 2026-10-21)
   Listens on two PRIVATE Supabase Realtime channels (the database's security rules decide who may listen; only the
   game server can send, so messages can't be forged by other players):
     tm:pub        auctions ('a'), new chat messages ('c'), vendors going live ('s')
     tm:u:<you>    your notifications ('n') and direct messages ('d')
   Messages arrive in a compact form (one-letter keys, base-36 times) and are unpacked here.
   Everything that used to poll every few seconds now waits for a push, and polls slowly as a fallback:
   TMRT.every(fastMs, slowMs) → slowMs while connected, fastMs if Realtime is down or you're signed out.
   API: TMRT.on(event, fn) · TMRT.ok() · TMRT.every(fast, slow) · TMRT.auction(packed) · TMRT.stats() */
(function (w, d) {
  'use strict';
  if (w.TMRT) return;
  var subs = {}, S = { pub: false, me: false, uid: null, chans: [], recv: 0, last: 0, since: 0, tries: 0, boot: 0 };
  function on(ev, fn) { (subs[ev] = subs[ev] || []).push(fn); return function () { subs[ev] = (subs[ev] || []).filter(function (f) { return f !== fn; }); }; }
  function fire(ev, p) { S.recv++; S.last = Date.now(); (subs[ev] || []).concat(subs['*'] || []).forEach(function (f) { try { f(p, ev); } catch (e) { console.warn('[rt]', ev, e); } }); }
  function sb() { return w.__cfgSupabase || null; }
  function ok() { return S.pub && S.me; }
  function teardown() { var c = sb(); S.chans.forEach(function (ch) { try { c && c.removeChannel ? c.removeChannel(ch) : ch.unsubscribe(); } catch (_) {} }); S.chans = []; S.pub = S.me = false; }
  function sub(topic, flag) {
    var ch = sb().channel(topic, { config: { private: true } });
    ch.on('broadcast', { event: '*' }, function (m) { if (m && m.event) fire(m.event, m.payload || {}); });
    ch.subscribe(function (st) {
      var was = ok(); S[flag] = st === 'SUBSCRIBED'; if (ok() && !was) { S.since = Date.now(); S.tries = 0; fire('ready', {}); }
      if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') { if (was) fire('lost', { st: st }); if (st !== 'CLOSED') later(); }
    });
    S.chans.push(ch);
  }
  var _later = null;
  function later() { if (_later) return; var wait = Math.min(60000, 2000 * Math.pow(2, S.tries++)); _later = setTimeout(function () { _later = null; S.uid = null; connect(); }, wait); }
  function connect() {
    var c = sb(); if (!c || !c.channel || !c.auth) { if (++S.boot < 90) setTimeout(connect, 2000); return; }
    c.auth.getSession().then(function (r) {
      var s = r && r.data && r.data.session; if (!s || !s.user) { teardown(); S.uid = null; return; }
      if (S.uid === s.user.id && S.chans.length) return;
      teardown(); S.uid = s.user.id;
      try { if (c.realtime && c.realtime.setAuth) c.realtime.setAuth(s.access_token); } catch (_) {}
      sub('tm:pub', 'pub'); sub('tm:u:' + s.user.id, 'me');
    }).catch(function () { later(); });
    if (!S.hooked && c.auth.onAuthStateChange) { S.hooked = true;
      c.auth.onAuthStateChange(function (ev, s) {
        if (ev === 'SIGNED_OUT') { teardown(); S.uid = null; return; }
        if (s && s.access_token) { try { c.realtime.setAuth(s.access_token); } catch (_) {} }   // keep the private channels authorised past the hourly token refresh
        if ((ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') && s && s.user && s.user.id !== S.uid) connect();
      }); }
  }
  /** unpack a compact auction push → the same shape the API returns */
  function auction(p) {
    if (!p || !p.i) return null; if (p.g) return { id: p.i, gone: true };
    var M = { q: 'quick', s: 'show', c: 'custom' };
    return { id: p.i, a: { topUsd: p.t || null, bids: p.n || 0, startUsd: p.s, endsAt: p.e ? new Date(parseInt(p.e, 36) * 1000).toISOString() : null, mode: M[p.m] || 'custom',
      won: p.w === 1 ? { usd: p.t, name: p.x } : null, noSale: p.w === 2, hasReserve: p.r !== -1, reserveMet: p.r !== 0, topName: p.x || null,
      nextUsd: p.t ? Math.max(p.t + 1, Math.round(p.t * 105) / 100) : p.s } };
  }
  function every(fast, slow) { return ok() ? slow : fast; }
  w.TMRT = { on: on, ok: ok, every: every, auction: auction, connect: connect, stats: function () { return { connected: ok(), received: S.recv, last: S.last, since: S.since }; } };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', connect); else connect();
  d.addEventListener('visibilitychange', function () { if (!d.hidden && !ok() && S.uid !== null) { S.uid = null; connect(); } });
})(window, document);
