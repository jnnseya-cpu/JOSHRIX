(function(){
  var API = (window.JOSHRIX_API_BASE || '');
  var $p = function(x){ return document.getElementById(x); };
  var esc = function(s){ return String(s == null ? '' : s).replace(/[<>&"]/g, function(c){ return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); };
  var keyHdr = function(){ var k = ''; try { k = sessionStorage.getItem('jx.modKey') || ''; } catch(e){} return { 'x-admin-key': k }; };
  var money = function(m){ return '£' + (Number(m || 0) / 100).toFixed(2); };

  function load(){
    var status = $p('payoutStatus').value;
    $p('payoutHint').textContent = 'Loading…';
    fetch(API + '/api/admin-payouts?status=' + encodeURIComponent(status), { headers: keyHdr() })
      .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
      .then(function(res){
        var list = $p('payoutList'); list.innerHTML = '';
        if (!res.ok) { $p('payoutHint').textContent = '⚠ ' + (res.j.error || 'failed'); return; }
        var rows = res.j.requests || [];
        var owed = rows.reduce(function(s, r){ return s + Number(r.netMinor || 0); }, 0);
        $p('payoutHint').textContent = rows.length
          ? rows.length + ' request' + (rows.length === 1 ? '' : 's') + ' · ' + money(owed) + ' net'
          : 'Nothing in this state.';
        rows.forEach(function(r){
          var row = document.createElement('div');
          row.style.cssText = 'display:flex;flex-wrap:wrap;gap:.5rem 1rem;align-items:center;border:1px solid var(--stroke,#26263a);border-radius:10px;padding:.6rem .9rem';
          row.innerHTML = '<b style="min-width:96px;font-family:var(--mono,monospace)">' + money(r.amountMinor) + '</b>'
            + '<span style="font-size:.78rem;color:var(--muted,#9d9db3)">fee ' + money(r.feeMinor) + ' → net <b>' + money(r.netMinor) + '</b> · '
            + esc(r.rail) + (r.kycRequired ? ' · <b style="color:#fbbf24">KYC REQUIRED</b>' : '')
            + ' · <code style="color:var(--cyan,#D92D3F)">' + esc(r.walletId) + '</code></span>'
            + '<span class="pAct" style="margin-left:auto;display:flex;gap:.4rem"></span>'
            + '<span class="pMsg" style="font-size:.78rem;color:var(--muted,#9d9db3)"></span>';
          // Only offer transitions the ledger will actually accept:
          //   requested -> approved | rejected | paid      approved -> paid
          var offer = status === 'requested' ? ['approved', 'rejected', 'paid'] : status === 'approved' ? ['paid'] : [];
          var act = row.querySelector('.pAct');
          offer.forEach(function(d){
            var b = document.createElement('button');
            b.className = 'btn btn-ghost btn-sm';
            b.textContent = d === 'approved' ? 'Approve' : d === 'rejected' ? 'Reject' : 'Mark paid';
            b.addEventListener('click', function(){
              var warn = d === 'paid'
                ? 'Mark ' + money(r.netMinor) + ' as PAID?\n\nOnly do this once the money has actually left the payout rail. This is not reversible from here.'
                : d === 'rejected'
                  ? 'Reject this withdrawal?\n\n' + money(r.amountMinor) + ' returns to the creator’s available balance.'
                  : 'Approve ' + money(r.netMinor) + '?\n\nThe amount stays reserved until you mark it paid.';
              if (!confirm(warn)) return;
              act.querySelectorAll('button').forEach(function(x){ x.disabled = true; });
              fetch(API + '/api/admin-payouts', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, keyHdr()),
                body: JSON.stringify({ id: r.id, decision: d }) })
                .then(function(rr){ return rr.json().then(function(j){ return { ok: rr.ok, j: j }; }); })
                .then(function(res2){
                  if (!res2.ok) {
                    act.querySelectorAll('button').forEach(function(x){ x.disabled = false; });
                    row.querySelector('.pMsg').textContent = '⚠ ' + (res2.j.error || 'failed');
                    return;
                  }
                  act.innerHTML = '';
                  row.querySelector('.pMsg').textContent = '✓ ' + res2.j.note;
                })
                .catch(function(){
                  act.querySelectorAll('button').forEach(function(x){ x.disabled = false; });
                  row.querySelector('.pMsg').textContent = '⚠ Could not reach the server';
                });
            });
            act.appendChild(b);
          });
          list.appendChild(row);
        });
      })
      .catch(function(){ $p('payoutHint').textContent = '⚠ Could not reach the payout desk'; });
  }
  $p('btnLoadPayouts').addEventListener('click', load);
  $p('payoutStatus').addEventListener('change', load);
})();
