/* Studio is for signed-in creators only — no account, no forge. Runs first so
   the page never flashes before the redirect. Tester/device accounts count
   (they exist in jx.profile after signup); login returns the user here. */
(function () {
  try {
    var p = JSON.parse(localStorage.getItem('jx.profile') || '{}');
    // require the EMAIL specifically: it is the identity the server binds the ACU
    // grant to, so a profile without one cannot forge anyway — and accepting a
    // bare displayName let a hand-written localStorage entry through the gate.
    if (!p.email || String(p.email).indexOf('@') < 1) location.replace('login.html?next=studio.html');
  } catch (e) { location.replace('login.html?next=studio.html'); }
})();
