/* Growth tools bill a real wallet, so an unsigned visitor is sent to sign in. */
(function () {
  try {
    var p = JSON.parse(localStorage.getItem('jx.profile') || '{}');
    if (!p.email || String(p.email).indexOf('@') < 1) location.replace('login.html?next=growth.html');
  } catch (e) { location.replace('login.html?next=growth.html'); }
})();
