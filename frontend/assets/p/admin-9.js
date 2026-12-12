/* The failure panel. Read-only: it changes nothing and can break nothing. */
(function(){
  var API = (window.JOSHRIX_API_BASE || '');
  var esc = function(x){ return String(x == null ? '' : x).replace(/[<>&"]/g, function(c){ return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); };
  var key = function(){ try { return sessionStorage.getItem('jx.modKey') || ''; } catch(e){ return ''; } };
  var list = document.getElementById('failList');
  var msg = document.getElementById('failMsg');

  function load(){
    fetch(API + '/api/admin-stats', { headers: { 'x-admin-key': key() } })
      .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
      .then(function(res){
        if (!res.ok) { list.textContent = '⚠ ' + (res.j.error || 'could not load'); return; }
        var f = res.j.failures || { total: 0, groups: [] };
        if (!f.total) { list.innerHTML = '<b style="color:var(--signal)">Nothing has failed in the last 24 hours.</b>'; return; }
        list.innerHTML = '<b>' + esc(f.total) + ' failure(s) across ' + esc(f.groups.length) + ' operation(s)</b>'
          + f.groups.map(function(g){
              return '<div style="padding:.35rem 0;border-bottom:1px solid var(--stroke,#26263a)">'
                + '<code>' + esc(g.operation) + '</code> · ' + esc(g.category) + ' · <b>' + esc(g.count) + '</b>'
                + ' · last ' + esc(g.lastSeen)
                + '<br><span style="opacity:.8">ref <code>' + esc(g.latestReference) + '</code> — ' + esc(g.latestMessage) + '</span></div>';
            }).join('');
      })
      .catch(function(){ list.textContent = '⚠ Could not reach the admin bridge'; });
  }

  document.getElementById('btnFailRef').addEventListener('click', function(){
    var ref = (document.getElementById('failRef').value || '').trim().toLowerCase();
    if (!/^[0-9a-f]{8}$/.test(ref)) { msg.textContent = '⚠ A reference is 8 hexadecimal characters'; return; }
    msg.textContent = 'Looking up…';
    fetch(API + '/api/admin-stats?reference=' + encodeURIComponent(ref), { headers: { 'x-admin-key': key() } })
      .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
      .then(function(res){
        if (!res.ok) { msg.textContent = '⚠ ' + (res.j.error || 'lookup failed'); return; }
        if (!res.j.found) { msg.textContent = res.j.note || 'Not found'; return; }
        var f = res.j.failures[0];
        msg.innerHTML = '<code>' + esc(f.operation) + '</code> · ' + esc(f.category) + ' · ' + esc(f.at) + '<br><span style="opacity:.8">' + esc(f.message) + '</span>';
      })
      .catch(function(){ msg.textContent = '⚠ Could not reach the admin bridge'; });
  });

  document.getElementById('btnFailRefresh').addEventListener('click', load);
  (function waitForKey(){ if (!key()) { setTimeout(waitForKey, 1500); return; } load(); })();
})();
