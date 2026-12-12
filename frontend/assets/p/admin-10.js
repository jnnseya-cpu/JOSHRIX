(function(){
  var API = (window.JOSHRIX_API_BASE || '');
  var keyHdr = function(){ var k = ''; try { k = sessionStorage.getItem('jx.modKey') || ''; } catch(e){} return { 'x-moderation-key': k }; };
  var esc = function(s){ return String(s == null ? '' : s).replace(/[<>&"]/g, function(c){ return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); };
  var money = function(m){ return '£' + (Number(m || 0) / 100).toFixed(2); };

  function panel(title, bodyHtml){
    return '<div style="border:1px solid var(--stroke,#26263a);border-radius:10px;padding:.7rem .9rem">'
      + '<b style="font-family:var(--mono,monospace);font-size:.8rem;letter-spacing:.08em">' + esc(title) + '</b>'
      + '<div style="font-size:.85rem;color:var(--muted,#9d9db3);margin-top:.4rem">' + bodyHtml + '</div></div>';
  }
  function get(url, headers){
    return fetch(API + url, { headers: headers || {} })
      .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, code: r.status, j: j }; }); })
      .catch(function(){ return { ok: false, code: 0, j: { error: 'could not reach the server' } }; });
  }

  document.getElementById('btnDiag').addEventListener('click', function(){
    var out = document.getElementById('diagOut');
    out.innerHTML = '<p style="color:var(--muted,#9d9db3)">Running…</p>';
    Promise.all([
      get('/api/economy', keyHdr()),
      get('/api/traffic?days=30', keyHdr()),
      get('/api/seo-health'),
    ]).then(function(res){
      var html = '';

      var e = res[0];
      html += panel('MARGIN — /api/economy', !e.ok
        ? '⚠ ' + esc(e.j.error || ('HTTP ' + e.code))
        : 'worst alert <b>' + esc(e.j.summary.worstAlert) + '</b> · price floors '
          + (e.j.summary.floorsHolding ? 'holding' : '<b style="color:#f87171">BREACHED</b>')
          + ' · fixed overhead ' + money(e.j.summary.fixedMonthlyOverheadMinor) + '/mo'
          + (e.j.summary.repricesNeeded.length ? ' · reprice: <b>' + esc(e.j.summary.repricesNeeded.join(', ')) + '</b>' : ' · no reprice needed'));

      var tr = res[1];
      html += panel('ACQUISITION — /api/traffic (30d)', !tr.ok
        ? '⚠ ' + esc(tr.j.error || ('HTTP ' + tr.code))
        : esc(JSON.stringify(tr.j).slice(0, 400)));

      var s = res[2];
      html += panel('SEO — /api/seo-health', !s.ok
        ? '⚠ ' + esc(s.j.error || ('HTTP ' + s.code))
        : esc(JSON.stringify(s.j).slice(0, 400)));

      out.innerHTML = html;
    });
  });
})();
