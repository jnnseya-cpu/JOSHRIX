(function(){
  var API = (window.JOSHRIX_API_BASE || '');
  document.getElementById('btnWritePost').addEventListener('click', function(){
    var k = ''; try { k = sessionStorage.getItem('jx.modKey') || ''; } catch(e){}
    var msg = document.getElementById('blogMsg');
    var btn = document.getElementById('btnWritePost');
    btn.disabled = true;
    msg.textContent = 'The Content Agent is writing… (up to a minute)';
    fetch(API + '/api/blog-agent', { method:'POST', headers:{ 'Content-Type':'application/json', 'x-admin-key': k },
      body: JSON.stringify({ topic: document.getElementById('blogTopic').value.trim() || undefined }) })
      .then(function(r){ return r.json().then(function(j){ return { ok:r.ok, j:j }; }); })
      .then(function(res){
        btn.disabled = false;
        var escB = function(x){ return String(x == null ? '' : x).replace(/[<>&"]/g, function(c){ return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); };
        msg.innerHTML = res.ok
          ? '✓ Published: <a href="' + escB(res.j.url) + '" target="_blank" rel="noopener" style="color:var(--signal)">' + escB(res.j.title) + '</a> (' + escB(res.j.provider) + ')'
          : '⚠ ' + escB(res.j.error || 'failed') + (res.j.detail ? ' — ' + escB(res.j.detail) : '');
      })
      .catch(function(){ btn.disabled = false; msg.textContent = '⚠ Could not reach the Content Agent'; });
  });
})();
