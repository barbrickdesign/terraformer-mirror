/* ─────────────────────────────────────────────────────────────────────────────
   tm-storage-guard.js (Ryan 2026-10-20) — "exceeded the quota" fix.
   Browsers give each site ~5 MB of localStorage. Camp saves for many plots, caches and logs can fill it, and then
   things like signing in to the admin page fail ("Setting the value of 'tm-admin-auth' exceeded the quota").
   When a write doesn't fit, this frees space and tries again, in this order:
     1. throw-away data: caches, traces, layout prefs, the offline outbox of old requests, tag-print hand-overs;
     2. camp saves that are already safe in the cloud (tm-cloudsave keeps every plot's camp on the server and puts it
        back when you open that mine) — biggest first, never the plot you're playing right now;
   Sign-in sessions, your player record and unsynced camp saves are never removed.
   Load it first on every page (before Supabase).
   ───────────────────────────────────────────────────────────────────────────── */
(function (w) {
  'use strict';
  if (w.__tmStorageGuard || !w.Storage) return; w.__tmStorageGuard = true;
  var proto = w.Storage.prototype, orig = proto.setItem;
  var JUNK = /cache|Cache|snap(shot)?$|^cfgTrace|^tm-uil-|^tmTagPrint$|^tmgb\.|^tmOutbox$|^cfgCaveReturn$|_trace$|^__/;
  var KEEP = /^sb-|auth|^cfg_v2_player$|^tmDeviceId$|^tmCloudHashes$|^tm_ref$|^tm_pending/;
  function isQuota(e) { return e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014 || /quota/i.test(e.message || '')); }
  function h(str) { var x = 5381, i = str.length; while (i) x = (x * 33) ^ str.charCodeAt(--i); return (x >>> 0).toString(36) + ':' + str.length; }   // same as tm-cloudsave.js
  function currentPlot() { try { var e = JSON.parse(localStorage.getItem('cfgCaveEntry') || 'null'); return e && e.plotId ? String(e.plotId) : ''; } catch (_) { return ''; } }
  function free(store, needKey) {
    var keys = []; for (var i = 0; i < store.length; i++) { var k = store.key(i); if (k && k !== needKey) keys.push(k); }
    var size = function (k) { try { return (store.getItem(k) || '').length; } catch (_) { return 0; } };
    // 1 — throw-away data
    var junk = keys.filter(function (k) { return JUNK.test(k) && !KEEP.test(k); });
    if (junk.length) { junk.forEach(function (k) { try { store.removeItem(k); } catch (_) {} }); return junk.length; }
    // 2 — camp saves already in the cloud (their stored hash matches), biggest first, not the current plot
    var hashes = {}; try { hashes = JSON.parse(store.getItem('tmCloudHashes') || '{}') || {}; } catch (_) {}
    var cur = currentPlot();
    var synced = keys.filter(function (k) { if (!/^cfgMine_/.test(k) || (cur && k.slice(-cur.length - 1) === '_' + cur)) return false; var v = store.getItem(k) || ''; return hashes[k] && hashes[k] === h(v); })
      .sort(function (a, b) { return size(b) - size(a); });
    if (synced.length) { var n = 0; synced.slice(0, Math.max(1, Math.ceil(synced.length / 3))).forEach(function (k) { try { store.removeItem(k); delete hashes[k]; n++; } catch (_) {} });
      try { orig.call(store, 'tmCloudHashes', JSON.stringify(hashes)); } catch (_) {} return n; }
    return 0;
  }
  proto.setItem = function (key, val) {
    try { return orig.call(this, key, val); }
    catch (e) {
      if (!isQuota(e)) throw e;
      for (var round = 0; round < 4; round++) {
        if (!free(this, key)) break;
        try { var r = orig.call(this, key, val); try { console.info('[storage] made room for', key); } catch (_) {} return r; } catch (e2) { if (!isQuota(e2)) throw e2; }
      }
      throw e;
    }
  };
})(window);
