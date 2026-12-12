(function(){
  var esc = function(s){ return String(s == null ? '' : s).replace(/[<>&"]/g, function(c){ return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); };
  fetch((window.JOSHRIX_API_BASE || '') + '/api/arcade').then(function(r){ return r.json(); }).then(function(j){
    var b = document.getElementById('topGamesBody'), games = (j.games || []).slice(0, 10);
    b.innerHTML = games.length ? games.map(function(g, i){
      return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(g.title) + '</b></td><td>' + esc(g.language || '—') + '</td><td>' + Number(g.plays || 0).toLocaleString() + '</td><td><a href="' + esc(g.playUrl) + '" style="color:var(--signal)">▶ Play</a></td></tr>';
    }).join('') : '<tr><td colspan="5" style="color:var(--muted)">The chart fills as games go live — <a href="studio.html" style="color:var(--signal)">forge the first</a>.</td></tr>';
  }).catch(function(){ document.getElementById('topGamesBody').innerHTML = '<tr><td colspan="5" style="color:var(--muted)">Could not load the chart.</td></tr>'; });
})();
