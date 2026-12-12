/* plan buttons: signed-in accounts go straight to live subscription checkout;
   signed-out visitors go to signup first */
(function(){
  var MAP = { 'Choose Creator': 'creator', 'Choose Creator Pro': 'creator_pro', 'Choose Studio': 'studio', 'Choose Business': 'business' };
  document.querySelectorAll('.tier a.btn').forEach(function(a){
    var plan = MAP[a.textContent.trim()];
    if (!plan) return;
    a.addEventListener('click', function(e){
      var prof = {};
      try { prof = JSON.parse(localStorage.getItem('jx.profile') || '{}'); } catch (err) {}
      if (!prof.serverWalletId) return;   // no wallet yet → signup flow as linked
      e.preventDefault();
      a.textContent = 'Opening checkout…';
      /* Intent, not revenue — Stripe settles the plan, and a webhook is the only
         honest place to count a subscription that was actually paid for. */
      try { JX.track('begin_checkout', { id: plan }); } catch (e) {}
      fetch((window.JOSHRIX_API_BASE || '') + '/api/subscribe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId: plan, walletId: prof.serverWalletId })
      }).then(function(r){ return r.json(); }).then(function(j){
        if (j.checkoutUrl) { location.href = j.checkoutUrl; }
        else { a.textContent = j.mode === 'demo' ? 'Demo — Stripe key pending' : (j.error || 'Try again'); }
      }).catch(function(){ a.textContent = 'Try again'; });
    });
  });
})();
