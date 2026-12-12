(function(){
  var API = (window.JOSHRIX_API_BASE || '');
  var $q = function(x){ return document.getElementById(x); };
  try { $q('modKey').value = sessionStorage.getItem('jx.modKey') || ''; } catch(e){}
  function esc(s){ return String(s == null ? '' : s).replace(/[<>&"]/g, function(c){ return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); }
  function decide(id, action, note, row){
    fetch(API + '/api/moderation', { method:'POST', headers:{'Content-Type':'application/json','x-admin-key':$q('modKey').value},
      body: JSON.stringify({ id: id, action: action, note: note || undefined }) })
      .then(function(r){ return r.json().then(function(j){ return { ok:r.ok, j:j }; }); })
      .then(function(res){
        if (res.ok) { row.style.opacity = '.45'; row.querySelector('.qact').innerHTML = action === 'approve' ? '<span style="color:#4ade80">✓ APPROVED — link is now public</span>' : '<span style="color:#f87171">✕ REJECTED</span>'; }
        else alert(res.j.error || 'Action failed');
      }).catch(function(){ alert('Could not reach the moderation API'); });
  }
  $q('btnLoadQueue').addEventListener('click', function(){
    var key = $q('modKey').value.trim();
    if (!key) { $q('queueHint').textContent = 'Enter the MODERATION_KEY set in your Vercel env.'; return; }
    try { sessionStorage.setItem('jx.modKey', key); } catch(e){}
    $q('queueHint').textContent = 'Loading…';
    fetch(API + '/api/moderation', { headers: { 'x-admin-key': key } })
      .then(function(r){ return r.json().then(function(j){ return { ok:r.ok, status:r.status, j:j }; }); })
      .then(function(res){
        var list = $q('queueList'); list.innerHTML = '';
        if (!res.ok) { $q('queueHint').textContent = '⚠ ' + (res.j.error || ('HTTP ' + res.status)); return; }
        var pending = res.j.pending || [];
        $q('queueHint').textContent = pending.length + ' game' + (pending.length === 1 ? '' : 's') + ' awaiting review';
        if (!pending.length) { list.innerHTML = '<span style="color:var(--muted,#9d9db3);font-size:.9rem">Queue clear — nothing pending.</span>'; return; }
        pending.forEach(function(g){
          var row = document.createElement('div');
          row.style.cssText = 'display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;border:1px solid var(--stroke,#26263a);border-radius:10px;padding:.7rem .9rem';
          row.innerHTML = '<div style="flex:1 1 260px;min-width:200px"><b>' + esc(g.title) + '</b>'
            + (g.language ? ' <span style="font-size:.75rem;color:var(--muted,#9d9db3)">[' + esc(g.language) + ']</span>' : '')
            + '<div style="font-size:.85rem;color:var(--muted,#9d9db3)">' + esc(g.summary || '') + '</div>'
            + '<div style="font-size:.78rem;color:var(--muted,#9d9db3)">' + esc(g.id) + (g.creator_email ? ' · ' + esc(g.creator_email) : '') + '</div></div>'
            + '<div class="qact" style="display:flex;gap:.5rem;flex-wrap:wrap">'
            + '<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener" href="/play/' + encodeURIComponent(g.id) + '?preview=1&w=' + encodeURIComponent(g.creator_wallet || '') + '">▶ Play</a>'
            + '<button class="btn btn-primary btn-sm qa-approve">✓ Approve</button>'
            + '<button class="btn btn-ghost btn-sm qa-reject" style="color:#f87171">✕ Reject</button></div>';
          row.querySelector('.qa-approve').addEventListener('click', function(){ decide(g.id, 'approve', null, row); });
          row.querySelector('.qa-reject').addEventListener('click', function(){
            var note = prompt('Rejection reason (shown to the creator):') || '';
            decide(g.id, 'reject', note, row);
          });
          list.appendChild(row);
        });
      }).catch(function(){ $q('queueHint').textContent = '⚠ Could not reach the moderation API'; });
  });
})();
