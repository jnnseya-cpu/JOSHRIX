/* The forge self-test. Read-only on this platform's data; it spends provider
   money, so every button asks first and says what it will cost in calls. */
(function(){
  var API = (window.JOSHRIX_API_BASE || '');
  var esc = function(x){ return String(x == null ? '' : x).replace(/[<>&"]/g, function(c){ return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); };
  var key = function(){ try { return sessionStorage.getItem('jx.modKey') || ''; } catch(e){ return ''; } };
  var out = document.getElementById('selfOut');
  var msg = document.getElementById('selfMsg');

  function row(name, p){
    if (!p || p.ok === false) {
      return '<div style="border:1px solid var(--stroke,#26263a);border-radius:10px;padding:.6rem .8rem">'
        + '<b>' + esc(name) + '</b> — <span style="color:#ff6b6b">did not answer</span>'
        + '<br><span style="opacity:.8;font-size:.82rem">' + esc((p && p.error) || 'no result') + '</span></div>';
    }
    var ship = p.wouldShip
      ? '<span style="color:var(--signal)">would ship</span>'
      : '<span style="color:#ffb347">answered but the gate REJECTED it</span>';
    return '<div style="border:1px solid var(--stroke,#26263a);border-radius:10px;padding:.6rem .8rem">'
      + '<b>' + esc(name) + '</b> — ' + ship
      + '<br><span style="opacity:.8;font-size:.82rem">'
      + esc((p.bytes || 0).toLocaleString()) + ' bytes · ' + esc(Math.round((p.ms || 0) / 1000)) + 's'
      + (p.outputTokens ? ' · ' + esc(p.outputTokens.toLocaleString()) + ' output tokens' : '')
      + ' · canvas ' + (p.hasCanvas ? 'present' : 'absent')
      + (p.usesEngine ? ' · uses the 3D runtime' : '')
      + '</span>'
      + ((p.gateNotes && p.gateNotes.length)
          ? '<br><span style="opacity:.9;font-size:.82rem;color:#ffb347">' + esc(p.gateNotes.join(' · ')) + '</span>'
          : '')
      + '</div>';
  }

  function run(mode, calls){
    if (!confirm('Run the ' + mode + ' self-test?\n\nThis makes ' + calls + ' full-size generation(s) against live AI providers and spends real money. It can take a few minutes.')) return;
    msg.textContent = 'Running — full-size builds take a while…';
    out.innerHTML = '';
    fetch(API + '/api/forge-selftest?mode=' + mode, { headers: { 'x-admin-key': key() } })
      .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
      .then(function(res){
        if (!res.ok) { msg.textContent = '⚠ ' + (res.j.error || 'self-test failed'); return; }
        var lanes = res.j.lanes || {};
        msg.textContent = 'Done in ' + Math.round((res.j.totalMs || 0) / 1000) + 's · build ' + (res.j.build || '?') + (res.j.cached ? ' (cached)' : '');
        out.innerHTML = Object.keys(lanes).map(function(m){
          var l = lanes[m];
          return '<div><b style="font-family:var(--mono,monospace);letter-spacing:.08em">' + esc(m.toUpperCase()) + ' LANE</b> — '
            + esc(l.answered) + '/' + esc(l.of) + ' answered, <b>' + esc(l.wouldShip) + '/' + esc(l.of) + ' would ship</b></div>'
            + ['claude','gemini','openai'].map(function(n){ return row(n, l.providers[n]); }).join('');
        }).join('');
      })
      .catch(function(){ msg.textContent = '⚠ Could not reach the forge self-test'; });
  }

  document.getElementById('btnSelf3d').addEventListener('click', function(){ run('3d', 3); });
  document.getElementById('btnSelf2d').addEventListener('click', function(){ run('2d', 3); });
  document.getElementById('btnSelfBoth').addEventListener('click', function(){ run('both', 6); });
})();
