/* The Growth Brief desk. Everything here is key-gated at /api/growth-brief; this
   screen only displays and submits — every rule about what a valid brief is, and
   who may approve one, is enforced server-side. */
(function(){
  var API = (window.JOSHRIX_API_BASE || '');
  var esc = function(x){ return String(x == null ? '' : x).replace(/[<>&"]/g, function(c){ return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); };
  var key = function(){ try { return sessionStorage.getItem('jx.modKey') || ''; } catch(e){ return ''; } };
  var force = document.getElementById('briefInForce');
  var list = document.getElementById('briefList');
  var msg = document.getElementById('briefMsg');

  function loadInForce(){
    /* 204 is the normal answer, so it is reported as baseline rather than as a
       failure — the one state an operator must not misread. */
    fetch(API + '/api/growth-brief?channel=seo', { headers: { 'x-admin-key': key() } })
      .then(function(r){
        if (r.status === 204) { force.innerHTML = '<strong>No brief in force.</strong> The Content Agent is on baseline behaviour — the editorial calendar, as before.'; return null; }
        if (!r.ok) return r.json().then(function(j){ force.textContent = '⚠ ' + (j.error || ('HTTP ' + r.status)); return null; });
        return r.json();
      })
      .then(function(j){
        if (!j || !j.brief) return;
        var b = j.brief;
        force.innerHTML = '<strong>In force:</strong> ' + esc(b.brief_id) + ' v' + esc(b.brief_version)
          + ' · ' + esc(b.market) + '/' + esc(b.locale)
          + ' · expires ' + esc(b.expires_at)
          + '<br><span style="color:var(--muted,#9d9db3)">Objective: ' + esc(b.objective) + ' — audience: ' + esc(b.audience) + '</span>';
      })
      .catch(function(){ force.textContent = '⚠ Could not reach the brief desk'; });
  }

  function loadList(){
    fetch(API + '/api/growth-brief?list=1', { headers: { 'x-admin-key': key() } })
      .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
      .then(function(res){
        if (!res.ok) { list.textContent = '⚠ ' + (res.j.error || 'could not load the archive'); return; }
        var rows = res.j.briefs || [];
        if (!rows.length) { list.textContent = 'No briefs have been approved yet.'; return; }
        list.innerHTML = rows.map(function(b){
          var withdraw = b.status === 'approved'
            ? ' <button class="btn btn-ghost btn-sm jxWithdraw" data-id="' + esc(b.briefId) + '" data-v="' + esc(b.briefVersion) + '" style="padding:.1rem .5rem;font-size:.72rem">withdraw</button>'
            : '';
          return '<div style="padding:.35rem 0;border-bottom:1px solid var(--stroke,#26263a)">'
            + '<code>' + esc(b.briefId) + ' v' + esc(b.briefVersion) + '</code> · ' + esc(b.status)
            + ' · ' + esc(b.market) + '/' + esc(b.locale)
            + ' · score ' + esc(b.opportunityScore) + ' / confidence ' + esc(b.confidence)
            + ' · expires ' + esc(b.expiresAt)
            + ' · steered ' + esc(b.artefacts == null ? 0 : b.artefacts) + ' item(s)' + withdraw
            + (b.objective ? '<br><span style="opacity:.8">' + esc(b.objective) + '</span>' : '')
            + '</div>';
        }).join('');
        Array.prototype.forEach.call(list.querySelectorAll('.jxWithdraw'), function(btn){
          btn.addEventListener('click', function(){
            msg.textContent = 'Withdrawing…';
            fetch(API + '/api/growth-brief', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-key': key() },
              body: JSON.stringify({ archive: { briefId: btn.getAttribute('data-id'), briefVersion: Number(btn.getAttribute('data-v')) } }) })
              .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
              .then(function(res){ msg.textContent = res.ok ? '✓ Withdrawn' : '⚠ ' + (res.j.error || 'failed'); loadList(); loadInForce(); })
              .catch(function(){ msg.textContent = '⚠ Could not reach the brief desk'; });
          });
        });
      })
      .catch(function(){ list.textContent = '⚠ Could not reach the brief desk'; });
  }

  document.getElementById('btnApproveBrief').addEventListener('click', function(){
    var raw = document.getElementById('briefJson').value.trim();
    if (!raw) { msg.textContent = '⚠ Paste a brief first'; return; }
    var parsed;
    /* Parsed here only to catch a typo before a round trip. The contract itself
       is checked server-side, where it cannot be skipped. */
    try { parsed = JSON.parse(raw); } catch (e) { msg.textContent = '⚠ That is not valid JSON: ' + e.message; return; }
    var btn = this; btn.disabled = true; msg.textContent = 'Validating against Growth Brief v1…';
    fetch(API + '/api/growth-brief', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-key': key() },
      body: JSON.stringify({ brief: parsed }) })
      .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, status: r.status, j: j }; }); })
      .then(function(res){
        btn.disabled = false;
        if (res.ok) {
          msg.textContent = '✓ ' + (res.j.result === 'duplicate' ? 'Already approved, unchanged' : 'Approved and frozen') + ': ' + res.j.briefId + ' v' + res.j.briefVersion;
          loadList(); loadInForce();
          return;
        }
        /* 422 carries the exact field failures, which is the only useful reply
           to "it did not work". */
        var detail = (res.j.issues || []).map(function(i){ return i.path + ': ' + i.message; })
          .concat(res.j.failures || []).join(' · ');
        msg.innerHTML = '⚠ ' + esc(res.j.error || ('HTTP ' + res.status)) + (detail ? '<br><span style="opacity:.8">' + esc(detail) + '</span>' : '');
      })
      .catch(function(){ btn.disabled = false; msg.textContent = '⚠ Could not reach the brief desk'; });
  });

  document.getElementById('btnRefreshBriefs').addEventListener('click', function(){ loadList(); loadInForce(); });

  /* The panel waits for the admin key rather than firing a guaranteed 401 — the
     same pattern the stats block above uses. */
  (function waitForKey(){ if (!key()) { setTimeout(waitForKey, 1500); return; } loadInForce(); loadList(); })();
})();
