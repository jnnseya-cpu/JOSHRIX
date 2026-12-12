/* Was onsubmit="return false" in the markup. An inline event handler is
   script that 'unsafe-inline' has to permit, so the last one moved here and
   the CSP stopped allowing any. */
(function(){
  var f = document.getElementById('profileForm');
  if (f) f.addEventListener('submit', function(e){ e.preventDefault(); });
})();
(function () {
  const $ = (id) => document.getElementById(id);
  const TYPE_LABEL = { creator: 'SOLO CREATOR', studio: 'STUDIO TEAM', business: 'BUSINESS / BRAND', enterprise: 'ENTERPRISE', education: 'EDUCATION', buyer: 'PLAYER / BUYER', admin: 'PLATFORM ADMIN' };

  function render(p) {
    $('pName').textContent = p.displayName || 'Your Name';
    $('pMeta').textContent = (p.handle ? p.handle.toUpperCase() : '@HANDLE') + ' · ' + (TYPE_LABEL[p.accountType] || 'OPERATOR') + (p.country ? ' · ' + p.country.toUpperCase() : '');
    $('pTypeBadge').textContent = TYPE_LABEL[p.accountType] || 'CREATOR';
    $('pBioView').textContent = p.bio || 'Tell the world what you forge.';
    const av = $('pAvatar');
    av.innerHTML = p.avatar ? '<img src="' + String(p.avatar).replace(/"/g, '&quot;') + '" alt="profile photo" style="width:100%;height:100%;object-fit:cover">'
                            : ((p.displayName || 'J')[0] || 'J').toUpperCase();
    if (p.cover) $('pCover').style.backgroundImage = 'url(' + p.cover + ')';
  }

  const p = jxStore.get();
  render(p);
  $('pfName').value = p.displayName || ''; $('pfHandle').value = p.handle || '';
  $('pfType').value = p.accountType || 'creator'; $('pfCountry').value = p.country || 'United Kingdom';
  $('pfLang').value = p.language || 'en'; $('pfSite').value = p.website || ''; $('pfBio').value = p.bio || '';

  jxStore.onStatus((s) => {
    const el = $('saveState');
    if (s === 'saving') { el.textContent = '⋯ SAVING'; el.className = 'pill amber'; }
    else if (s === 'local') { el.textContent = '✓ SAVED ON THIS DEVICE'; el.className = 'pill'; }
    else { el.textContent = '✓ ALL CHANGES SAVED'; el.className = 'pill green'; }
  });
  jxStore.onChange(render);

  const bind = (id, key, ev) => $(id).addEventListener(ev || 'input', () => jxStore.save({ [key]: $(id).value }));
  bind('pfName', 'displayName'); bind('pfHandle', 'handle'); bind('pfBio', 'bio'); bind('pfSite', 'website');
  bind('pfType', 'accountType', 'change'); bind('pfCountry', 'country', 'change'); bind('pfLang', 'language', 'change');

  $('pAvatar').addEventListener('click', () => jxStore.pickImage('avatar'));
  $('btnPhoto').addEventListener('click', () => jxStore.pickImage('avatar'));
  $('pCover').addEventListener('click', () => jxStore.pickImage('cover'));
  $('btnCover').addEventListener('click', () => jxStore.pickImage('cover'));

  /* real record numbers: server balance is the ONE truth; local copy re-syncs */
  const API = (window.JOSHRIX_API_BASE || '');
  $('prAcu').textContent = (p.acu || 0).toLocaleString();
  if (p.serverWalletId) {
    (window.jxAuthHeaders ? window.jxAuthHeaders() : Promise.resolve({})).then((auth) => fetch(API + '/api/wallet-init', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, auth),
      body: JSON.stringify({ walletId: p.serverWalletId, email: p.email || undefined, name: p.displayName || p.handle || undefined , ref: (window.jxRef&&window.jxRef())}), signal: AbortSignal.timeout(8000) }))
      .then(r => r.json()).then(j => {
        if (j && j.mode === 'live' && typeof j.balance === 'number') {
          $('prAcu').textContent = Number(j.balance).toLocaleString();
          jxStore.save({ acu: Number(j.balance) });   // re-sync the local copy
        }
      }).catch(() => {});
  }
  if (p.serverWalletId) {
    fetch(API + '/api/my-games', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ walletId: p.serverWalletId}), signal: AbortSignal.timeout(8000) })
      .then(r => r.json()).then(j => {
        const games = (j && j.games) || [];
        $('prGames').textContent = games.length;
        if (games.length) $('prGamesRead').textContent = games.filter(g => g.status === 'approved').length + ' LIVE IN THE ARCADE';
        $('prPlays').textContent = Number((j && j.totalPlays) || 0).toLocaleString();
      }).catch(() => {});
  }

  /* Danger Zone — delete account: server wallet, local data, and sign-in session */
  $('btnDeleteAcct').addEventListener('click', async () => {
    if (!confirm('Delete your JOSHRIX account?\n\nThis removes your profile from this device and deletes your ACU wallet on our servers (remaining balance is forfeited). This cannot be undone.')) return;
    if (!confirm('Last check — really delete everything?')) return;
    const msg = $('delMsg');
    msg.textContent = 'Deleting…';
    try {
      if (p.serverWalletId) {
        await fetch(API + '/api/wallet-init', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, await (window.jxAuthHeaders ? window.jxAuthHeaders() : {})),
          body: JSON.stringify({ walletId: p.serverWalletId, action: 'delete' , ref: (window.jxRef&&window.jxRef())}), signal: AbortSignal.timeout(10000) });
      }
    } catch (e) { /* wallet delete best-effort; local wipe proceeds */ }
    try { if (window.jxAuth && window.jxAuth.enabled) { const a = await window.jxAuth.ready; await a.signOut(); } } catch (e) {}
    try {
      Object.keys(localStorage).filter(k => k.indexOf('jx.') === 0).forEach(k => localStorage.removeItem(k));
      sessionStorage.clear();
    } catch (e) {}
    msg.textContent = '✓ Account deleted.';
    setTimeout(() => { location.href = 'index.html'; }, 900);
  });
})();
