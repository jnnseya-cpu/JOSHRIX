(function(){
  var API = (window.JOSHRIX_API_BASE || '');
  var $g = function(x){ return document.getElementById(x); };
  function keyHdr(){ var k = ''; try { k = sessionStorage.getItem('jx.modKey') || ''; } catch(e){} return { 'x-admin-key': k }; }
  function esc(s){ return String(s == null ? '' : s).replace(/[<>&"]/g, function(c){ return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); }
  function grant(wid, amt, cb){
    fetch(API + '/api/admin-wallets', { method:'POST', headers: Object.assign({ 'Content-Type':'application/json' }, keyHdr()),
      body: JSON.stringify({ walletId: wid, amount: amt }) })
      .then(function(r){ return r.json().then(function(j){ return { ok:r.ok, j:j }; }); })
      .then(function(res){ cb(res.ok ? null : (res.j.error || 'failed'), res.j); })
      .catch(function(){ cb('Could not reach the server'); });
  }
  $g('btnLoadWallets').addEventListener('click', function(){
    $g('walletsHint').textContent = 'Loading…';
    fetch(API + '/api/admin-wallets', { headers: keyHdr() })
      .then(function(r){ return r.json().then(function(j){ return { ok:r.ok, j:j }; }); })
      .then(function(res){
        var list = $g('walletsList'); list.innerHTML = '';
        if (!res.ok) { $g('walletsHint').textContent = '⚠ ' + (res.j.error || 'failed'); return; }
        var ws = res.j.wallets || [];
        $g('walletsHint').textContent = ws.length + ' wallet' + (ws.length === 1 ? '' : 's') + ' · ' + ws.reduce(function(s,w){ return s + w.balance; }, 0).toLocaleString() + ' ACUs outstanding';
        ws.forEach(function(w){
          var row = document.createElement('div');
          row.style.cssText = 'display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;border:1px solid var(--stroke,#26263a);border-radius:10px;padding:.6rem .9rem';
          var PLAN_IDS = ['explorer','creator','creator_pro','studio','business','enterprise'];
          row.innerHTML = '<b style="min-width:110px">' + esc(w.name || (w.email ? w.email.split('@')[0] : 'Unnamed')) + '</b>'
            + '<span style="font-size:.78rem;color:var(--muted,#9d9db3)"><b class="wcatname">' + esc(w.category) + '</b>' + (w.email ? ' · ' + esc(w.email) : '') + ' · <code style="color:var(--cyan,#D92D3F)">' + esc(w.id) + '</code></span>'
            + (w.category === 'purchased'
                ? '<span style="font-size:.72rem;color:var(--muted,#9d9db3);border:1px solid var(--stroke,#26263a);border-radius:999px;padding:.28rem .6rem">💳 paid · locked</span>'
                : '<button class="btn btn-ghost btn-sm wcat">' + (w.category === 'tester' ? 'Revoke tester' : 'Make tester') + '</button>')
            + '<select class="wplan" style="background:rgba(255,255,255,.04);border:1px solid var(--stroke,#26263a);border-radius:8px;padding:.35rem .5rem;color:inherit;font-size:.78rem">'
            + PLAN_IDS.map(function(p){ return '<option value="' + p + '"' + ((w.plan || 'explorer') === p ? ' selected' : '') + '>' + p.replace('_', ' ') + '</option>'; }).join('') + '</select>'
            + '<button class="btn btn-ghost btn-sm wsetplan">Set plan</button>'
            + '<b class="wbal" style="margin-left:auto">' + Number(w.balance).toLocaleString() + ' ACU</b>'
            + '<button class="btn btn-ghost btn-sm wgrant">＋2,000</button>';
          row.querySelector('.wgrant').addEventListener('click', function(){
            var b = row.querySelector('.wgrant'); b.disabled = true;
            grant(w.id, 2000, function(err, j){
              if (err) { b.disabled = false; alert(err); return; }
              row.querySelector('.wbal').textContent = Number(j.balance).toLocaleString() + ' ACU';
              b.textContent = '✓ granted'; setTimeout(function(){ b.textContent = '＋2,000'; b.disabled = false; }, 1500);
            });
          });
          // Tester designation is the ONLY door to free AI credit, so it is an
          // explicit decision per account, never a side effect of signing up.
          var catBtn = row.querySelector('.wcat');
          if (catBtn) catBtn.addEventListener('click', function(){
            var isTester = row.querySelector('.wcatname').textContent === 'tester';
            var next = isTester ? 'standard' : 'tester';
            if (!confirm(isTester
              ? 'Gate this account?\n\nIt loses free refills and must top up like every other customer.'
              : 'Make this account a tester?\n\nIt can refill itself to the tester ceiling for free, spending real provider money, until you revoke it.')) return;
            catBtn.disabled = true;
            fetch(API + '/api/admin-wallets', { method:'POST', headers: Object.assign({ 'Content-Type':'application/json' }, keyHdr()),
              body: JSON.stringify({ walletId: w.id, category: next }) })
              .then(function(r){ return r.json().then(function(j){ return { ok:r.ok, j:j }; }); })
              .then(function(res2){
                catBtn.disabled = false;
                if (!res2.ok) { alert(res2.j.error || 'failed'); return; }
                row.querySelector('.wcatname').textContent = res2.j.category;
                catBtn.textContent = res2.j.category === 'tester' ? 'Revoke tester' : 'Make tester';
              }).catch(function(){ catBtn.disabled = false; alert('Could not reach the server'); });
          });
          row.querySelector('.wsetplan').addEventListener('click', function(){
            var b = row.querySelector('.wsetplan');
            var p = row.querySelector('.wplan').value;
            var give = confirm('Set plan "' + p + '"' + (p !== 'explorer' ? '\n\nOK = also grant this plan’s monthly ACUs now\nCancel-then-OK path not needed — choosing Cancel sets the plan WITHOUT granting ACUs.' : ''));
            b.disabled = true;
            fetch(API + '/api/admin-wallets', { method:'POST', headers: Object.assign({ 'Content-Type':'application/json' }, keyHdr()),
              body: JSON.stringify({ walletId: w.id, plan: p, grantMonthlyAcu: give }) })
              .then(function(r){ return r.json().then(function(j){ return { ok:r.ok, j:j }; }); })
              .then(function(res2){
                b.disabled = false;
                if (!res2.ok) { alert(res2.j.error || 'failed'); return; }
                b.textContent = '✓ ' + res2.j.planName;
                row.querySelector('.wbal').textContent = Number(res2.j.balance).toLocaleString() + ' ACU';
                setTimeout(function(){ b.textContent = 'Set plan'; }, 2000);
              }).catch(function(){ b.disabled = false; alert('Could not reach the server'); });
          });
          list.appendChild(row);
        });
        // live search over the loaded list — find a person by name, email, or ID
        var flt = $g('walletFilter');
        flt.style.display = 'block';
        if (!flt.dataset.wired) {
          flt.dataset.wired = '1';
          flt.addEventListener('input', function(){
            var q = flt.value.trim().toLowerCase();
            Array.prototype.forEach.call($g('walletsList').children, function(row){
              row.style.display = (!q || row.textContent.toLowerCase().indexOf(q) !== -1) ? '' : 'none';
            });
          });
        }
      }).catch(function(){ $g('walletsHint').textContent = '⚠ Could not reach the server'; });
  });
  $g('btnGrant').addEventListener('click', function(){
    var wid = $g('grantWid').value.trim(), amt = parseInt($g('grantAmt').value, 10);
    if (!wid) { $g('grantMsg').textContent = 'Enter a wallet ID, email, or name.'; return; }
    $g('grantMsg').textContent = 'Granting…';
    grant(wid, amt, function(err, j){
      if (err && j && j.matches && j.matches.length) {
        // several people match — show them so the admin can pick the exact wallet
        $g('grantMsg').innerHTML = '⚠ ' + esc(err) + '<br>' + j.matches.map(function(m){
          return '• ' + esc(m.name || 'Unnamed') + (m.email ? ' · ' + esc(m.email) : '') + ' · <code style="color:var(--cyan,#D92D3F)">' + esc(m.id) + '</code> · ' + Number(m.balance).toLocaleString() + ' ACU';
        }).join('<br>');
        return;
      }
      var who = (!err && (j.matchedName || j.matchedEmail)) ? (' to ' + esc(j.matchedName || j.matchedEmail)) : '';
      $g('grantMsg').innerHTML = err ? ('⚠ ' + esc(err)) : ('✓ ' + amt.toLocaleString() + ' ACUs granted' + who + ' — new balance ' + Number(j.balance).toLocaleString());
    });
  });
})();
