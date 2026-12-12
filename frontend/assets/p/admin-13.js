/* Real platform stats — loaded with the admin key once the bridge is unlocked. */
(function(){
  function loadStats(){
    var key = '';
    try { key = sessionStorage.getItem('jx.modKey') || ''; } catch(e){}
    if (!key) { setTimeout(loadStats, 1500); return; }
    fetch('/api/admin-stats', { headers: { 'x-admin-key': key } })
      .then(function(r){ return r.ok ? r.json() : null; })
      .then(function(j){
        if (!j) return;
        var g = j.games || {}, m = j.money || {};
        var set = function(id, v, barId, pct){ var el = document.getElementById(id); if (el) el.textContent = Number(v || 0).toLocaleString(); var b = document.getElementById(barId); if (b) b.style.width = Math.min(100, pct) + '%'; };
        set('sGames', g.games_total, 'sGamesBar', Number(g.games_total || 0) * 5);
        document.getElementById('sGamesRead').textContent = (g.games_rejected || 0) + ' REJECTED LIFETIME';
        set('sPending', g.games_pending, 'sPendingBar', Number(g.games_pending || 0) * 10);
        set('sApproved', g.games_approved, 'sApprovedBar', Number(g.games_approved || 0) * 5);
        set('sPlays', g.plays_total, 'sPlaysBar', Number(g.plays_total || 0) / 5);
        set('sWallets', g.wallets, 'sWalletsBar', Number(g.wallets || 0) * 2);
        /* THE ONE ITEM COSTING MONEY TODAY, made visible. The Revoke control
           has always been there; what was missing was any reason to look at
           it. Only shown when there is something to say. */
        (function(){
          var warn = document.getElementById('testerWarn');
          if (!warn) return;
          var n = Number(g.testers || 0);
          if (!n) { warn.style.display = 'none'; return; }
          var held = Number(g.tester_acu_held || 0);
          var refilled = Number(g.testers_refilled || 0);
          var last = g.tester_last_refill ? String(g.tester_last_refill) : null;
          warn.style.display = 'block';
          warn.innerHTML = '<b>' + n.toLocaleString() + ' tester wallet' + (n === 1 ? '' : 's')
            + ' can refill for free</b> — holding ' + held.toLocaleString() + ' ACUs right now.'
            + (refilled ? ' ' + refilled.toLocaleString() + ' ' + (refilled === 1 ? 'has' : 'have') + ' already refilled'
                + (last ? ', most recently ' + last.replace('T', ' ').slice(0, 16) : '') + '.' : '')
            + '<br><span style="opacity:.85">This is the only free AI on the platform and it is real provider spend. Use <b>Revoke tester</b> below on any you no longer need; a wallet that has purchased is locked and cannot be reclassified either way.</span>';
        })();
        document.getElementById('sWalletsRead').textContent = 'ACU OUTSTANDING: ' + Number(g.acu_outstanding || 0).toLocaleString();
        set('sDist', g.dist_requests, 'sDistBar', Number(g.dist_requests || 0) * 10);
        set('sMoney', m.events, 'sMoneyBar', Number(m.events || 0) * 5);
        document.getElementById('sMoneyRead').textContent = 'ACU CREDITED VIA STRIPE: ' + Number(m.acu_credited || 0).toLocaleString();
        set('sFounders', m.founders, 'sFoundersBar', Number(m.founders || 0) * 10);
      }).catch(function(){});
  }
  loadStats();
})();
