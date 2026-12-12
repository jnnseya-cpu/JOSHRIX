(function(){
  var f = document.getElementById('contactForm');
  f.addEventListener('submit', async function(e){
    e.preventDefault();
    var m = document.getElementById('cMsg');
    var btn = f.querySelector('button[type=submit]');
    btn.disabled = true; m.textContent = 'Sending…';
    try {
      var r = await fetch((window.JOSHRIX_API_BASE || '') + '/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: document.getElementById('cn').value,
          email: document.getElementById('ce').value,
          topic: document.getElementById('ct').value,
          message: document.getElementById('cm').value,
          website: f.querySelector('input[name=website]').value
        }),
        signal: AbortSignal.timeout(20000)
      });
      var j = await r.json().catch(function(){ return null; });
      if (r.ok) { m.textContent = '✓ Sent — we reply to your email.'; f.reset(); }
      else { m.textContent = '✕ ' + ((j && j.error) || 'Could not send — try again.'); }
    } catch (err) { m.textContent = '✕ Connection problem — try again.'; }
    btn.disabled = false;
  });
})();
