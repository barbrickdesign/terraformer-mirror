/* ─────────────────────────────────────────────────────────────────────────────
   tm-cloudsave.js — every plot's camp / rock mine / crystal cavern follows you to
   any device (PC ↔ phone ↔ tablet ↔ work PC).

   Each plot's save lives in localStorage as cfgMine_<userId>_<plotId> while you
   play (instant, works offline). This module keeps the cloud copy
   (public.tm_mine_saves, one row per plot) in step:
     • push   — only saves that changed, every 20 s while playing, immediately when
                you leave a mine, hide the tab, sign out, hand over to another
                device or get signed out for inactivity;
     • pull   — on start-up (everything changed since this device last synced) and
                right before a mine opens (that plot), so you always continue from
                the newest copy, whichever device made it.
   Newest wins on the server too (saved_at), so a stale tab can't overwrite progress.
   ───────────────────────────────────────────────────────────────────────────── */
(function (w) {
  'use strict';
  if (w.TMCloud) return;
  var PREFIX = 'cfgMine_', PUSH_MS = 20000, HASH_KEY = 'tmCloudHashes', SYNC_KEY = 'tmCloudSyncedAt';
  var hashes = {}; try { hashes = JSON.parse(localStorage.getItem(HASH_KEY) || '{}') || {}; } catch (_) {}
  var pushing = null, timer = null;

  function sb() { return w.__cfgSupabase || null; }
  function session() { var c = sb(); if (!c) return Promise.resolve(null); return c.auth.getSession().then(function (r) { return r && r.data && r.data.session || null; }).catch(function () { return null; }); }
  function h(str) { var x = 5381, i = str.length; while (i) x = (x * 33) ^ str.charCodeAt(--i); return (x >>> 0).toString(36) + ':' + str.length; }
  function deviceLabel() { try { return (w.TMSession && w.TMSession.deviceId) || ''; } catch (_) { return ''; } }
  function plotOf(key) { return String(key).split('_').pop(); }
  function savedAt(s) { return Number(s && (s.idleAt || s.savedAt)) || 0; }
  // How far along a camp is — same formula as public.tm_camp_progress(). A copy that has lost most
  // of the progress (a blank camp opened before the cloud copy loaded) never wins over a real one.
  function progress(s) { s = s || {}; var n = function (v) { return Number(v) || 0; };
    return n(s.xp) + n(s.level) * 500 + n(s.workers) * 300 + n(s.furnaces) * 200 + n(s.drill) * 400 + (s.helipadOwned ? 800 : 0) + (s.jewelryTable ? 300 : 0) + (s.sluice ? 300 : 0) + n(s.earnedTotal) * 0.05; }
  function lostProgress(local, remote) { var pr = progress(remote); return pr > 1500 && progress(local) < pr * 0.5; }

  /** Push every cfgMine_<me>_* save that changed since the last successful push. */
  function push(force) {
    if (pushing) return pushing;
    pushing = session().then(function (sess) {
      if (!sess) return { skipped: 'signed out' };
      var me = PREFIX + 'sb_' + sess.user.id + '_', batch = [], keys = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i); if (!k || k.indexOf(me) !== 0) continue;
        var raw = localStorage.getItem(k); if (!raw) continue;
        var hk = h(raw); if (!force && hashes[k] === hk) continue;
        var obj; try { obj = JSON.parse(raw); } catch (_) { continue; }
        if (!obj || typeof obj !== 'object') continue;
        batch.push({ plot_id: plotOf(k), save: obj, saved_at: savedAt(obj) || Date.now() }); keys.push([k, hk]);
      }
      if (!batch.length) return { pushed: 0 };
      var chunks = []; for (var j = 0; j < batch.length; j += 25) chunks.push([batch.slice(j, j + 25), keys.slice(j, j + 25)]);
      return chunks.reduce(function (p, ch) {
        return p.then(function () {
          return sb().rpc('tm_mine_saves_put', { p_saves: ch[0], p_device: deviceLabel() }).then(function (r) {
            if (r.error) throw r.error;
            ch[1].forEach(function (kv) { hashes[kv[0]] = kv[1]; });
            var gp = r.data && r.data.guardedPlots;
            if (gp && gp.length) { gp.forEach(function (pid) { restorePlot(sess, pid); }); }
            try { localStorage.setItem(HASH_KEY, JSON.stringify(hashes)); } catch (_) {}
          });
        });
      }, Promise.resolve()).then(function () { return { pushed: batch.length }; });
    }).catch(function (e) { console.warn('[TMCloud] push failed (kept on this device):', e && e.message); return { error: e && e.message }; })
      .then(function (r) { pushing = null; return r; });
    return pushing;
  }

  function mergeInto(local, remote) {
    var merged = Object.assign({}, local || {}, remote || {});
    // tunnels: keep whichever copy has dug further, per mine
    if (local && local.caveTunnels) {
      var dug = function (ct) { var n = 0; try { Object.keys((ct && ct.tunnels) || {}).forEach(function (ti) { n += Object.keys(ct.tunnels[ti].dug || {}).length; }); } catch (_) {} return n; };
      merged.caveTunnels = Object.assign({}, local.caveTunnels, (remote && remote.caveTunnels) || {});
      Object.keys(local.caveTunnels).forEach(function (mt) { var r2 = remote && remote.caveTunnels && remote.caveTunnels[mt]; if (!r2 || dug(local.caveTunnels[mt]) > dug(r2)) merged.caveTunnels[mt] = local.caveTunnels[mt]; });
    }
    return merged;
  }
  /** Pull newer cloud copies into localStorage. plotId optional (all plots when omitted). */
  function pull(plotId) {
    return session().then(function (sess) {
      if (!sess) return { skipped: 'signed out' };
      var q = sb().from('tm_mine_saves').select('plot_id,save,saved_at,updated_at').eq('user_id', sess.user.id);
      var since = null;
      if (plotId) q = q.eq('plot_id', String(plotId));
      else { try { since = localStorage.getItem(SYNC_KEY + '_' + sess.user.id); } catch (_) {} if (since) q = q.gt('updated_at', since); }
      return q.limit(1000).then(function (r) {
        if (r.error) throw r.error;
        var applied = 0, newest = since;
        (r.data || []).forEach(function (row) {
          var key = PREFIX + 'sb_' + sess.user.id + '_' + row.plot_id;
          var local = null; try { local = JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) {}
          if (!local || Number(row.saved_at) > savedAt(local) || lostProgress(local, row.save)) {
            var merged = mergeInto(local, row.save);
            try { var str = JSON.stringify(merged); localStorage.setItem(key, str); hashes[key] = h(str); applied++; } catch (_) {}
          }
          if (!newest || row.updated_at > newest) newest = row.updated_at;
        });
        try { localStorage.setItem(HASH_KEY, JSON.stringify(hashes)); if (newest && !plotId) localStorage.setItem(SYNC_KEY + '_' + sess.user.id, newest); } catch (_) {}
        return { applied: applied, rows: (r.data || []).length };
      });
    }).catch(function (e) { console.warn('[TMCloud] pull failed (using this device\'s copy):', e && e.message); return { error: e && e.message }; });
  }
  /** The server refused this device's copy because it had lost the camp's progress: take the cloud copy. */
  function restorePlot(sess, pid) {
    sb().from('tm_mine_saves').select('plot_id,save,saved_at').eq('user_id', sess.user.id).eq('plot_id', String(pid)).maybeSingle().then(function (r) {
      if (!r || r.error || !r.data) return;
      var key = PREFIX + 'sb_' + sess.user.id + '_' + r.data.plot_id, str = JSON.stringify(r.data.save);
      try { localStorage.setItem(key, str); hashes[key] = h(str); localStorage.setItem(HASH_KEY, JSON.stringify(hashes)); } catch (_) {}
      console.warn('[TMCloud] restored camp', pid, 'from the cloud (this device had a reset copy)');
      try { w.dispatchEvent(new CustomEvent('tm-camp-restored', { detail: { plotId: r.data.plot_id } })); } catch (_) {}
    });
  }
  /** Pull, but never wait longer than ms (offline play continues from the local copy). */
  function pullWithin(plotId, ms) { return Promise.race([pull(plotId), new Promise(function (r) { setTimeout(function () { r({ timeout: true }); }, ms || 2500); })]); }

  function start() { clearInterval(timer); timer = setInterval(function () { push(false); }, PUSH_MS); }
  w.addEventListener('tm-save-now', function () { push(false); });
  w.addEventListener('pagehide', function () { push(false); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') push(false); });
  start();

  w.TMCloud = { push: push, flush: function () { return push(false); }, pull: pull, pullWithin: pullWithin };
})(window);
