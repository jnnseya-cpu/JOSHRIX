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
  // record who signed in so every page can show the account chip + menu
  const rememberUser = (u, email) => {
    try {
      const p = JSON.parse(localStorage.getItem('jx.profile') || '{}');
      p.displayName = p.displayName || (u && u.displayName) || (email || (u && u.email) || '').split('@')[0] || 'Operator';
      p.email = p.email || (u && u.email) || email || '';
      localStorage.setItem('jx.profile', JSON.stringify(p));
    } catch (e) {}
  };
  if (!window.jxAuth || !window.jxAuth.enabled) {
    var gB = document.getElementById('btnGoogle');
    if (gB) gB.addEventListener('click', function(){ note.textContent = 'Google sign-in is unavailable in tester/device mode \u2014 use the form below.'; });
    // device-account mode: sign in = resume the account saved on this device
    form.removeAttribute('data-demo');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const human = window.jxHumanCheck ? window.jxHumanCheck(form) : { ok: true };
      if (!human.ok) { note.textContent = '\u2715 ' + human.reason; return; }
      let p = {};
      try { p = JSON.parse(localStorage.getItem('jx.profile') || '{}'); } catch (err) {}
      if (!(p.displayName || p.handle)) rememberUser(null, document.getElementById('li-email').value);
      const who = p.displayName || p.handle || '';
      note.textContent = '\u2713 Signed in on this device' + (who ? ' \u2014 welcome back, ' + who : '') + ' \u2014 opening your dashboard\u2026';
      setTimeout(() => location.href = NEXT, 600);
    });
    return;
  }
  form.removeAttribute('data-demo');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const human = window.jxHumanCheck ? window.jxHumanCheck(form) : { ok: true };
    if (!human.ok) { note.textContent = '\u2715 ' + human.reason; return; }
    note.textContent = 'Signing in\u2026';
    try {
      const a = await window.jxAuth.ready;
      const u = await a.signIn(document.getElementById('li-email').value, document.getElementById('li-pass').value);
      rememberUser(u, document.getElementById('li-email').value);
      location.href = NEXT;
    } catch (err) { note.textContent = '\u2715 ' + (window.jxAuth.friendly ? window.jxAuth.friendly(err) : (err && err.message || 'Sign-in failed')); }
  });
  document.getElementById('btnGoogle').addEventListener('click', async () => {
    note.textContent = 'Opening Google sign-in\u2026';
    try {
      const a = await window.jxAuth.ready;
      const u = await a.signInGoogle();   // on phones this navigates away and returns via redirect
      rememberUser(u);
      location.href = NEXT;
    } catch (err) { note.textContent = '\u2715 ' + (window.jxAuth.friendly ? window.jxAuth.friendly(err) : (err && err.message || 'Google sign-in failed')); }
  });
  // a Google redirect that came back with an error (e.g. unauthorised domain) must not fail silently
  (async () => {
    try { await window.jxAuth.ready; } catch (e) { return; }
    if (window.jxAuth.redirectError) note.textContent = '\u2715 ' + window.jxAuth.friendly(window.jxAuth.redirectError);
  })();
})();
