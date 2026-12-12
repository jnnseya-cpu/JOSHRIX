  /* Real data only. This grid renders whatever /api/arcade returns and nothing
     else — there is no placeholder card, which is why the section was visibly
     empty rather than quietly padded, and why it is worth fixing at the source
     rather than here. */
  (function () {
    var API = (window.JOSHRIX_API_BASE || '');
    var esc = function (t) { return String(t == null ? '' : t).replace(/[<>&"]/g, function (c) { return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); };
    fetch(API + '/api/arcade').then(function (r) { return r.json(); }).then(function (j) {
      var games = (j && j.games) || [];
      var box = document.getElementById('realWorlds');
      if (!games.length) { document.getElementById('worldsEmpty').style.display = 'block'; return; }
      games.slice(0, 6).forEach(function (g, i) {
        var a = document.createElement('a');
        /* NOT 'world reveal'. The IntersectionObserver that turns .reveal into
           .in runs once at load, before this fetch resolves, so a card created
           here is never observed and stays at opacity:0 forever. The section
           would have looked empty even with a full arcade behind it — which is
           why this was invisible: the bug needed games to show itself, and
           there have never been any. The class is added on the next frame so
           the transition still plays. */
        a.className = 'world reveal';
        a.href = 'play/' + encodeURIComponent(g.id);
        a.style.textDecoration = 'none';
        a.innerHTML =
          '<div class="art art-' + ((i % 3) + 1) + '"></div><div class="veil"></div>' +
          '<div class="live"><span class="dot"></span>LIVE · ' + Number(g.plays || 0).toLocaleString() + ' plays</div>' +
          '<div class="meta"><span class="genre">Forged in the Studio</span>' +
          '<h3>' + esc(g.title || 'Untitled world') + '</h3>' +
          '<p class="desc">' + esc((g.summary || '').slice(0, 120)) + '</p>' +
          '<span class="enter">Enter World <svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></div>';
        box.appendChild(a);
        requestAnimationFrame(function () { a.classList.add('in'); });
      });
    }).catch(function () { document.getElementById('worldsEmpty').style.display = 'block'; });
  })();
  