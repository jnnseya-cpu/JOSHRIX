(function(){
  var esc = function(x){ return String(x == null ? '' : x).replace(/[<>&"]/g, function(c){ return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); };
  /* This used to be six hues — magenta, cyan, orange, green, amber, purple —
     painted as a gradient behind every world card. It survived the palette
     work because it is built in JavaScript and only renders when the arcade
     has games in it, so no screenshot of this page ever showed it. The cards
     are flat surfaces now; the game's own artwork is the colour. */
  var SURFACES = ['#1B1E24', '#1E1B18', '#181C1B'];
  fetch((window.JOSHRIX_API_BASE || '') + '/api/arcade').then(function(r){ return r.json(); }).then(function(j){
    var g = document.getElementById('wGrid'), games = j.games || [];
    g.innerHTML = games.length ? games.slice(0, 12).map(function(x, i){
      return '<a class="card reveal in" style="text-decoration:none;color:inherit;background:' + SURFACES[i % SURFACES.length] + '" href="' + esc(x.playUrl) + '">'
        + '<span class="pill green">◉ LIVE · ' + Number(x.plays || 0).toLocaleString() + ' plays</span>'
        + '<h3 style="margin-top:.8rem">' + esc(x.title) + '</h3>'
        + (x.language ? '<span class="pill">' + esc(x.language) + '</span>' : '')
        + '<p style="margin-top:.7rem">' + esc(x.summary || 'A world forged on JOSHRIX.') + '</p></a>';
    }).join('') : '<p style="color:var(--muted)">The first live worlds appear here the moment moderation approves them — <a href="studio.html" style="color:var(--signal)">forge yours now</a>.</p>';
  }).catch(function(){ document.getElementById('wGrid').innerHTML = '<p style="color:var(--muted)">Could not load worlds — refresh to retry.</p>'; });
})();
