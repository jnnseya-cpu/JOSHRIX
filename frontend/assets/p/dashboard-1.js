(function () {
  if (!window.jxAuth || !window.jxAuth.enabled) return;
  window.jxAuth.ready.then((a) => a.onUser((u) => {
    const nav = document.querySelector('.nav-right');
    if (!nav) return;
    if (u) {
      // the store's identity chip already shows who you are — only add Sign Out
      const b = document.createElement('button');
      b.className = 'btn btn-ghost btn-sm';
      b.id = 'btnOut';
      b.textContent = 'Sign Out';
      b.addEventListener('click', () => a.signOut().then(() => location.href = 'index.html'));
      nav.appendChild(b);
      nav.querySelectorAll('a[href="login.html"], a[href="signup.html"]').forEach((el) => el.remove());
    }
  }));
})();
