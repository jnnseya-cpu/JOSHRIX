(() => {
const $ = id => document.getElementById(id);
$('btnRefMake').addEventListener('click', async () => {
  const handle = $('refHandle').value.trim();
  if (!handle) { $('refMsg').textContent = 'Choose a handle first (letters, numbers, dashes).'; return; }
  $('refMsg').textContent = 'Creating…';
  try {
    // A referral link earns real ACUs, so it belongs to an account: the wallet
    // identifies it and the token proves the account is yours.
    let prof = {}; try { prof = JSON.parse(localStorage.getItem('jx.profile') || '{}'); } catch (e) {}
    const r = await fetch((window.JOSHRIX_API_BASE || '') + '/api/referrals', {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, await (window.jxAuthHeaders ? window.jxAuthHeaders() : {})),
      body: JSON.stringify({ handle, walletId: prof.serverWalletId || undefined }), signal: AbortSignal.timeout(8000)
    });
    const j = await r.json();
    if (r.ok && j.link) {
      $('refLink').value = j.link;
      const s = j.stats || {};
      $('refMsg').textContent = (j.created ? '✓ Link created. ' : '✓ Your link. ')
        + s.referred + ' signed up · ' + s.paid + ' paid · ' + s.acuEarned + ' ACUs earned'
        + (s.status ? ' · ' + s.status : '')
        + '. You earn ' + s.rewardPerConversion + ' ACUs the first time someone you referred pays.';
    }
    else $('refMsg').textContent = '⚠ ' + (j.error || 'Could not create the link');
  } catch (e) { $('refMsg').textContent = '⚠ Could not reach the server.'; }
});
$('btnRefCopy').addEventListener('click', () => {
  if (!$('refLink').value) { $('refMsg').textContent = 'Create your link first.'; return; }
  try { navigator.clipboard.writeText($('refLink').value); $('btnRefCopy').textContent = '✓ Copied'; setTimeout(() => { $('btnRefCopy').textContent = '⧉ Copy'; }, 1600); }
  catch (e) { $('refLink').select(); document.execCommand('copy'); }
});
})();
