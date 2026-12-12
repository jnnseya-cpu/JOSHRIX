(function(){
  var API = (window.JOSHRIX_API_BASE || '');
  var grid = document.getElementById('arcGrid');
  var ICONS = ['🕹️','👾','🐉','🚀','⚔️','🏰','🌌','🎯','🧩','🏎️'];
  function esc(s){ return String(s == null ? '' : s).replace(/[<>&"]/g, function(c){ return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); }

  // The house builds ship with the site, so the shelf is never bare and there is
  // always something to play before the first creator game clears moderation.
  // A LIST, not one hardcoded card: WonderVerse shipped months after Dino Island
  // and never reached this shelf, because adding a game meant remembering to
  // edit this function. Adding one here is now one line.
  var HOUSE = [
    { href: 'games/midnight-post.html', icon: '📮', title: 'Midnight Post',
      blurb: 'Eight parcels, one night, one van. Drive the round before dawn.' },
    { href: 'games/wonderverse.html', icon: '🌌', title: 'WonderVerse',
      blurb: 'Gather the wonders in a twilight glade and light the Wonder Gate.' },
    { href: 'games/dino-island.html', icon: '🦖', title: 'Dino Island',
      blurb: 'Guardian of the Nest — a 3D wave-defence built on the JOSHRIX model library.' },
  ];
  function houseCard(g){
    var a = document.createElement('a');
    a.className = 'arc-card';
    a.href = g.href;
    a.style.textDecoration = 'none'; a.style.color = 'inherit';
    a.innerHTML = '<div class="arc-art">' + g.icon + '</div>'
      + '<div class="arc-body"><h3>' + esc(g.title) + '</h3>'
      + '<p>' + esc(g.blurb) + '</p>'
      + '<div class="arc-meta"><i>3D</i><i>English</i>'
      + '<i style="color:var(--text-3);border-color:var(--line)">◆ Studio build</i></div></div>';
    return a;
  }

  grid.innerHTML = '<div class="arc-empty">Loading the arcade…</div>';
  fetch(API + '/api/arcade').then(function(r){ return r.json(); }).then(function(j){
    var games = j.games || [];
    grid.innerHTML = '';
    HOUSE.forEach(function (g) { grid.appendChild(houseCard(g)); });
    if (!games.length) {
      var note = document.createElement('div');
      note.className = 'arc-empty';
      note.innerHTML = '<p style="font-size:1.05rem"><b>More shelves are being stocked.</b></p><p>Creator worlds land here the moment moderation clears them.<br>Want yours on this shelf? <a href="studio.html" style="color:var(--signal)">Forge it now</a>.</p>';
      grid.appendChild(note);
      return;
    }
    games.forEach(function(g, i){
      var a = document.createElement('a');
      a.className = 'arc-card';
      a.href = g.playUrl;
      a.style.textDecoration = 'none';
      a.style.color = 'inherit';
      a.innerHTML = '<div class="arc-art">' + ICONS[i % ICONS.length] + '</div>'
        + '<div class="arc-body"><h3>' + esc(g.title) + '</h3>'
        + '<p>' + esc(g.summary || 'A world forged on JOSHRIX.') + '</p>'
        + '<div class="arc-meta"><i>▶ ' + Number(g.plays || 0).toLocaleString() + ' plays</i>'
        + (g.language ? '<i>' + esc(g.language) + '</i>' : '') + '<i style="color:#4ade80;border-color:rgba(74,222,128,.4)">● Live</i></div></div>';
      grid.appendChild(a);
    });
  }).catch(function(){
    // the API being down must not take the house build down with it
    grid.innerHTML = '';
    HOUSE.forEach(function (g) { grid.appendChild(houseCard(g)); });
    var note = document.createElement('div');
    note.className = 'arc-empty';
    note.textContent = 'Could not reach the Arcade listing — check your connection and refresh.';
    grid.appendChild(note);
  });
})();
