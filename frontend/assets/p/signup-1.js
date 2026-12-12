(function () {
  const form = document.querySelector('form.form');
  // where to land after sign-in: honour ?next= (same-site pages only), default dashboard
  const NEXT = (function () {
    try {
      const n = new URLSearchParams(location.search).get('next') || '';
      return /^[a-z0-9-]+\.html$/i.test(n) ? n : 'dashboard.html';
    } catch (e) { return 'dashboard.html'; }
  })();
  try { sessionStorage.setItem('jx.next', NEXT); } catch (e) {}
  // carry the destination through to signup too
  document.querySelectorAll('a[href="signup.html"], a[href="login.html"]').forEach((a) => {
    if (NEXT !== 'dashboard.html') a.href = a.getAttribute('href') + '?next=' + NEXT;
  });

  const note = document.createElement('p');
  note.className = 'hint'; note.id = 'authStatus';
  form.appendChild(note);
  const fireWelcome = () => {
    try {
      const em = document.getElementById('su-email').value;
      const nm = document.getElementById('su-name').value;
      const hp = form.querySelector('input[name=website]');
      fetch((window.JOSHRIX_API_BASE || '') + '/api/welcome', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
        body: JSON.stringify({ email: em, name: nm, website: hp ? hp.value : '' })
      }).catch(() => {});
    } catch (e) {}
  };
  const saveProfile = () => jxStore.save({
    accountType: document.getElementById('accountType').value || 'creator',
    handle: document.getElementById('su-handle').value,
    displayName: document.getElementById('su-name').value,
    email: document.getElementById('su-email').value,
    country: document.getElementById('su-country').value,
  });
  const offerTestMode = () => {
    if (document.getElementById('btnTestMode')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'btnTestMode'; b.className = 'btn btn-ghost';
    b.textContent = '🧪 Continue as tester on this device';
    b.style.marginTop = '.8rem';
    b.addEventListener('click', () => {
      try { sessionStorage.setItem('jx.testMode', '1'); } catch (e) {}
      saveProfile();
      fireWelcome();
      note.textContent = '✓ Tester account created on this device — opening your dashboard…';
      setTimeout(() => location.href = NEXT, 600);
    });
    note.after(b);
  };
  if (!window.jxAuth || !window.jxAuth.enabled) {
    var gB = document.getElementById('btnGoogle');
    if (gB) gB.addEventListener('click', function(){ note.textContent = 'Google sign-in is unavailable in tester/device mode \u2014 use the form below.'; });
    note.textContent = window.jxAuth && window.jxAuth.testMode
      ? '🧪 Tester mode — this account lives on this device only.'
      : 'Local mode — your account lives on this device until launch.';
    form.removeAttribute('data-demo');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const human = window.jxHumanCheck ? window.jxHumanCheck(form) : { ok: true };
      if (!human.ok) { note.textContent = '\u2715 ' + human.reason; return; }
      saveProfile();
      fireWelcome();
      note.textContent = '\u2713 Account created on this device \u2014 opening your dashboard\u2026';
      setTimeout(() => location.href = NEXT, 700);
    });
    return;
  }
  form.removeAttribute('data-demo');
  note.textContent = '';
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
      const human = window.jxHumanCheck ? window.jxHumanCheck(form) : { ok: true };
      if (!human.ok) { note.textContent = '\u2715 ' + human.reason; return; }
    note.textContent = 'Creating your account…';
    try {
      const a = await window.jxAuth.ready;
      await a.signUp(
        document.getElementById('su-email').value,
        document.getElementById('su-pass').value,
        document.getElementById('su-name').value || document.getElementById('su-handle').value
      );
      saveProfile();
      fireWelcome();
      try { JX.track('sign_up', { method: 'email' }); } catch (e) {}
      note.textContent = '✓ Account created — entering your dashboard…';
      location.href = NEXT;
    } catch (err) {
      note.textContent = '✕ ' + (window.jxAuth.friendly ? window.jxAuth.friendly(err) : (err && err.message || 'Sign-up failed'));
      offerTestMode(); // real auth not ready yet? testing stays one tap away
    }
  });
  document.getElementById('btnGoogle').addEventListener('click', async () => {
    note.textContent = 'Opening Google sign-in…';
    try {
      const a = await window.jxAuth.ready;
      await a.signInGoogle();   // on phones this navigates away and returns via redirect
      location.href = NEXT;
    } catch (err) { note.textContent = '✕ ' + (window.jxAuth.friendly ? window.jxAuth.friendly(err) : (err && err.message || 'Google sign-in failed')); }
  });
  // a Google redirect that came back with an error (e.g. unauthorised domain) must not fail silently
  (async () => {
    try { await window.jxAuth.ready; } catch (e) { return; }
    if (window.jxAuth.redirectError) note.textContent = '✕ ' + window.jxAuth.friendly(window.jxAuth.redirectError);
  })();
})();
