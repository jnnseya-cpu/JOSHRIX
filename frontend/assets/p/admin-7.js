(function(){
  var API = (window.JOSHRIX_API_BASE || '');
  var $c = function(x){ return document.getElementById(x); };
  function key(){ try { return sessionStorage.getItem('jx.modKey') || ''; } catch(e){ return ''; } }
  function esc(s){ return String(s == null ? '' : s).replace(/[<>&"]/g, function(c){ return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); }
  var SEV = { info:'#9d9db3', success:'#4ade80', warning:'#fbbf24', critical:'#f87171' };
  fetch(API + '/api/comms').then(function(r){ return r.json(); }).then(function(j){
    var s = j.stats, chip = function(n, l){ return '<span style="border:1px solid var(--stroke,#26263a);border-radius:999px;padding:.35rem .8rem;font-size:.8rem"><b>' + n + '</b> ' + l + '</span>'; };
    $c('commStats').innerHTML = chip(s.events, 'catalogue events') + chip(s.categories, 'categories') + chip(s.mandatory, 'mandatory notices')
      + chip(s.channels.email, 'email') + chip(s.channels.inapp, 'in-app') + chip(s.channels.sms, 'sms') + chip(s.channels.push, 'push')
      + chip(j.emailProvider, 'email provider');
    var sel = $c('commEvent');
    j.catalogue.forEach(function(c){
      var og = document.createElement('optgroup'); og.label = c.name;
      c.events.forEach(function(e){ var o = document.createElement('option'); o.value = e.id; o.textContent = e.name + ' — ' + e.id; og.appendChild(o); });
      sel.appendChild(og);
    });
    $c('commCats').innerHTML = j.catalogue.map(function(c){
      return '<details style="border:1px solid var(--stroke,#26263a);border-radius:10px;padding:.6rem .9rem"><summary style="cursor:pointer;font-weight:600;font-size:.9rem">' + esc(c.name) + ' <span style="color:var(--muted,#9d9db3);font-weight:400">· ' + c.events.length + ' events</span></summary>'
        + '<div style="display:grid;gap:.45rem;margin-top:.6rem">' + c.events.map(function(e){
          return '<div style="display:flex;flex-wrap:wrap;gap:.4rem .8rem;align-items:center;font-size:.82rem">'
            + '<span style="color:' + SEV[e.severity] + '">●</span><b>' + esc(e.name) + '</b>'
            + (e.mandatory ? '<span style="border:1px solid rgba(248,113,113,.5);color:#f87171;border-radius:999px;padding:.05rem .5rem;font-size:.68rem">mandatory</span>' : '')
            + '<code style="color:var(--muted,#9d9db3)">' + esc(e.id) + '</code>'
            + '<span style="color:var(--muted,#9d9db3)">' + esc(e.subject) + '</span>'
            + '<span style="margin-left:auto;color:var(--cyan,#D92D3F);font-size:.72rem">' + e.channels.join(' · ') + '</span></div>';
        }).join('') + '</div></details>';
    }).join('');
  }).catch(function(){ $c('commStats').textContent = '⚠ Could not load the catalogue'; });
  $c('btnCommPreview').addEventListener('click', function(){
    window.open(API + '/api/comms?preview=' + encodeURIComponent($c('commEvent').value), '_blank', 'noopener');
  });
  $c('btnCommSend').addEventListener('click', function(){
    var to = $c('commTo').value.trim();
    if (!to) { $c('commMsg').textContent = 'Enter your email first.'; return; }
    $c('commMsg').textContent = 'Firing…';
    fetch(API + '/api/comms', { method:'POST', headers:{ 'Content-Type':'application/json', 'x-admin-key': key() },
      body: JSON.stringify({ event: $c('commEvent').value, to: to }) })
      .then(function(r){ return r.json().then(function(j){ return { ok:r.ok, j:j }; }); })
      .then(function(res){
        $c('commMsg').textContent = res.ok
          ? '✓ ' + res.j.deliveries.map(function(d){ return d.channel + ':' + d.status; }).join(' · ')
          : '⚠ ' + (res.j.error || 'failed');
      }).catch(function(){ $c('commMsg').textContent = '⚠ Could not reach the engine'; });
  });
  $c('btnCommLog').addEventListener('click', function(){
    fetch(API + '/api/comms?deliveries=1', { headers: { 'x-admin-key': key() } })
      .then(function(r){ return r.json(); }).then(function(j){
        var ds = j.deliveries || [];
        $c('commLog').innerHTML = ds.length ? ds.map(function(d){
          return '<div style="display:flex;gap:.8rem;flex-wrap:wrap;color:var(--muted,#9d9db3)"><code style="color:var(--cyan,#D92D3F)">' + esc(d.channel) + '</code><span>' + esc(d.event) + '</span><b style="color:' + (d.status === 'sent' ? '#4ade80' : '#9d9db3') + '">' + esc(d.status) + '</b><span>' + esc(d.provider || '') + ' · ' + new Date(d.created_at).toLocaleTimeString() + '</span></div>';
        }).join('') : '<span style="color:var(--muted,#9d9db3)">No deliveries yet — fire a test above.</span>';
      }).catch(function(){ $c('commLog').textContent = '⚠ Could not load deliveries'; });
  });
})();
