(function(){
  var API = (window.JOSHRIX_API_BASE || '');
  function verify(key, cb){
    fetch(API + '/api/moderation', { headers: { 'x-admin-key': key } })
      .then(function(r){ cb(r.status === 200, r.status); })
      .catch(function(){ cb(false, 0); });
  }
  function unlock(){
    var l = document.getElementById('adminLock');
    if (!l) return;                    // second verify already unlocked
    l.remove();
    document.body.style.overflow = '';
    var mk = document.getElementById('modKey');
    if (mk) mk.value = sessionStorage.getItem('jx.modKey') || '';
  }
  function attempt(){
    var key = document.getElementById('lockKey').value.trim();
    var msg = document.getElementById('lockMsg');
    if (!key) { msg.textContent = 'Enter the moderation key.'; return; }
    msg.style.color = '#9d9db3'; msg.textContent = 'Verifying…';
    verify(key, function(ok, status){
      if (ok) { try { sessionStorage.setItem('jx.modKey', key); } catch(e){} unlock(); }
      else {
        msg.style.color = '#f87171';
        /* A 500 used to fall through to "check your connection", so a server
           that was crashing looked like a network problem and was diagnosed as
           one. The status is shown now, because the difference between "your
           wifi" and "the API is throwing" is the difference between waiting and
           fixing. */
        msg.textContent =
          status === 401 ? 'Wrong key.' :
          status === 403 ? 'That key is not permitted.' :
          status === 429 ? 'Too many attempts — wait a minute and try again.' :
          status === 503 ? 'Server not fully configured (MODERATION_KEY or database missing).' :
          status === 0   ? 'Could not reach the server — check your connection.' :
          'The server returned an error (HTTP ' + status + '). Open /api/health — the "database" section names the cause.';
      }
    });
  }
  document.body.style.overflow = 'hidden';
  document.getElementById('lockGo').addEventListener('click', attempt);
  document.getElementById('lockKey').addEventListener('keydown', function(e){ if (e.key === 'Enter') attempt(); });
  // already unlocked this session? re-verify silently and skip the prompt
  var saved = '';
  try { saved = sessionStorage.getItem('jx.modKey') || ''; } catch(e){}
  if (saved) verify(saved, function(ok){ if (ok) unlock(); });
})();
