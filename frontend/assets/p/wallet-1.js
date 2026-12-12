(() => {
const $ = id => document.getElementById(id);
const API = (window.JOSHRIX_API_BASE || '');
const PKGS = [[500,'acu_5'],[1000,'acu_10'],[2500,'acu_25'],[5000,'acu_50'],[10000,'acu_100'],[25000,'acu_250'],[50000,'acu_500'],[100000,'acu_1000']];
const g = $('pkgGrid');
PKGS.forEach(([p, id], i) => {
  const d = document.createElement('div');
  d.className = 'pkg' + (id === 'acu_25' ? ' hot' : '');
  d.innerHTML = `<div class="price">£${(p/100).toLocaleString()}</div><div class="acus">${(p).toLocaleString()} ACUs</div><button class="btn btn-ghost buy">Buy</button>`;
  d.querySelector('.buy').addEventListener('click', async () => {
    const r = $('topupResult'); r.style.display = 'block';
    r.textContent = 'Creating payment intent…';
    try {
      let wid; try { wid = JSON.parse(localStorage.getItem('jx.profile') || '{}').serverWalletId; } catch (e) {}
      const resp = await fetch(API + '/api/topup', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packageId: id, method: 'card', walletId: wid || undefined }), signal: AbortSignal.timeout(7000) });
      const j = await resp.json().catch(() => null);
      if (resp.ok && j && j.checkoutUrl) { r.textContent = '→ Opening secure Stripe checkout…'; window.location.href = j.checkoutUrl; return; }
      if (!resp.ok || !j) { r.textContent = '✕ ' + ((j && j.error) || ('Payment could not start (HTTP ' + resp.status + ') — try again.')); return; }
      r.textContent = j.intent && typeof j.intent.acuCredited === 'number'
        ? `✓ ${j.intent.status} — ${j.intent.acuCredited.toLocaleString()} ACUs credited for £${(j.intent.amountMinor/100).toFixed(2)}`
        : '✕ Unexpected response — no charge was made. Try again.';
    } catch (e) {
      r.textContent = `✓ demo (offline) — ${(p).toLocaleString()} ACUs would be credited for £${(p/100).toFixed(2)} on gateway settlement`;
    }
  });
  g.appendChild(d);
});
const walletOf = () => { try { return (JSON.parse(localStorage.getItem('jx.profile') || '{}').serverWalletId) || ''; } catch (e) { return ''; } };
const authHeaders = async () => Object.assign({ 'Content-Type': 'application/json' }, await (window.jxAuthHeaders ? window.jxAuthHeaders() : {}));

/* Your saved destinations. The account reference itself is encrypted server-side
   and never comes back — only the label you chose and the last four characters,
   which is enough to tell two accounts apart and useless to anyone else. */
async function loadDestinations() {
  const list = $('destList'), sel = $('poDest'), w = walletOf();
  if (!w) { list.textContent = 'Open the Studio once to create your account, then add a destination here.'; return; }
  try {
    const r = await fetch(API + '/api/payout-destination?walletId=' + encodeURIComponent(w), { headers: await authHeaders() });
    const j = await r.json();
    if (!r.ok) { list.textContent = j.error || 'Could not load your destinations.'; return; }
    const ds = j.destinations || [];
    sel.innerHTML = ds.length
      ? ds.map(d => '<option value="' + d.id + '" data-rail="' + d.rail + '">' + d.label + ' ••••' + d.endsWith + '</option>').join('')
      : '<option value="">— add a destination below —</option>';
    list.innerHTML = ds.length
      ? ds.map(d => '<div style="display:flex;gap:.6rem;align-items:center;margin:.3rem 0">'
          + '<code style="color:var(--signal)">' + d.label + ' ••••' + d.endsWith + '</code>'
          + '<span style="font-size:.8rem">' + d.rail.replace(/_/g, ' ') + '</span>'
          + '<button class="btn btn-ghost btn-sm" data-del="' + d.id + '">Remove</button></div>').join('')
      : (j.configured === false
          ? '⚠ The server cannot store destinations yet — PAYOUT_SECRET is not set, and an account number will not be saved unencrypted.'
          : 'No destinations yet. Add one below and it becomes selectable above.');
    list.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true;
      await fetch(API + '/api/payout-destination', { method: 'DELETE', headers: await authHeaders(),
        body: JSON.stringify({ walletId: w, id: b.getAttribute('data-del') }) });
      loadDestinations();
    }));
  } catch (e) { list.textContent = 'Could not reach the server.'; }
}

$('btnAddDest').addEventListener('click', async () => {
  const r = $('destResult'); r.style.display = 'block';
  const w = walletOf();
  if (!w) { r.textContent = '✕ Open the Studio once first — a destination belongs to an account.'; return; }
  const reference = $('dRef').value.trim();
  if (!reference) { r.textContent = '✕ Enter the account reference to pay into.'; return; }
  r.textContent = 'Saving…';
  try {
    const resp = await fetch(API + '/api/payout-destination', { method: 'POST', headers: await authHeaders(),
      body: JSON.stringify({ walletId: w, rail: $('dRail').value, label: $('dLabel').value.trim(), reference }),
      signal: AbortSignal.timeout(8000) });
    const j = await resp.json();
    if (resp.ok) {
      $('dRef').value = '';                    // never leave it on screen
      r.textContent = '✓ Saved as ' + j.destination.label + ' ••••' + j.destination.endsWith + '. It is encrypted and never shown in full again.';
      loadDestinations();
    } else r.textContent = '✕ ' + (j.error || 'Could not save that destination.');
  } catch (e) { r.textContent = '✕ Could not reach the server.'; }
});

$('btnPayout').addEventListener('click', async () => {
  const r = $('payoutResult'); r.style.display = 'block';
  const amt = parseInt($('poAmt').value, 10);
  const railSel = $('poRail').value;
  const rail = railSel === 'bank_transfer_instant' ? 'bank_transfer' : railSel;
  const instant = railSel === 'bank_transfer_instant';
  const destinationId = $('poDest').value;
  if (!destinationId) { r.textContent = '✕ Add a payout destination first — we need to know where to send the money.'; return; }
  r.textContent = 'Submitting payout request…';
  try {
    /* walletId names the earnings account, the token proves it is yours, and
       destinationId names one of YOUR saved destinations — the server checks
       all three, because this endpoint decides both whose money moves and
       where it lands. */
    const resp = await fetch(API + '/api/payout', {
      method: 'POST', headers: await authHeaders(),
      body: JSON.stringify({ walletId: walletOf() || undefined, amountMinor: amt, rail, instant, destinationId }),
      signal: AbortSignal.timeout(8000) });
    const j = await resp.json();
    /* The server's own `note` says the thing that matters — the request is
       RESERVED AND QUEUED, and a person releases it. This used to be dropped on
       the floor, so a creator saw "requested ... ETA 1 day(s)" and reasonably
       read that as money already on its way. Nothing about the payout is
       automated yet: /api/payout queues, an operator executes the rail by hand
       and marks it paid. Showing an ETA without saying what it is measured from
       is the part that misleads, not the rail's name. */
    r.textContent = resp.ok
      ? '\u2713 ' + j.payout.status + ' \u2014 \u00a3' + (j.payout.amountMinor/100).toFixed(2) + ' via ' + j.payout.rail + (j.payout.instant ? ' (instant)' : '')
        + '\nto ' + j.payout.destination.label + ' \u2022\u2022\u2022\u2022' + j.payout.destination.endsWith
        + '\nfee \u00a3' + (j.payout.feeMinor/100).toFixed(2) + ' \u2192 you receive \u00a3' + (j.payout.netMinor/100).toFixed(2)
        + '\n' + (j.note || 'Reserved and queued for operator release.')
        + '\nThe rail then takes about ' + j.payout.etaDays + ' day(s) once it is released.'
        + (j.payout.kycRequired ? '\n\u26a0 KYC verification required for this amount' : '')
      : '\u2715 ' + (j.error || 'failed');
  } catch (e) {
    // Never report a queued payout that was not queued. The old handler
    // answered "\u2713 demo (offline) \u2014 payout request would be queued", which is a
    // success message for a request that never reached the server.
    r.textContent = '\u2715 Could not reach the server \u2014 nothing was requested. Try again in a moment.';
  }
});
loadDestinations();
/* The refill link appears only when the SERVER says this wallet is a designated
   tester — free credit is not a client-side decision. The local jx.profile flag
   only stands in offline/demo mode, where there is no real balance to be wrong
   about. */
const applyLocalAcu = (skipBalance, serverCategory) => {
  try {
    const p = JSON.parse(localStorage.getItem('jx.profile') || '{}');
    if (serverCategory ? serverCategory === 'tester' : p.testerAcuGranted) {
      if (!skipBalance) $('wAcu').textContent = (p.acu || 0).toLocaleString();
      $('wAcuCat').insertAdjacentHTML('beforeend', ' · 🧪 <a href="#" id="btnRefill" style="color:var(--signal)">refill</a>');
      const rf = document.getElementById('btnRefill');
      if (rf && !rf.dataset.wired) {
        rf.dataset.wired = '1';
        rf.addEventListener('click', async (e) => {
          e.preventDefault();
          const prof = JSON.parse(localStorage.getItem('jx.profile') || '{}');
          // A real wallet exists → the server decides, and a refusal is shown as
          // a refusal. Falling back to a local number here would paint a balance
          // the account does not have, and the next forge would 402 anyway.
          if (prof.serverWalletId) {
            try {
              const rr = await fetch(API + '/api/wallet-init', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ walletId: prof.serverWalletId, action: 'refill' , ref: (window.jxRef&&window.jxRef())}), signal: AbortSignal.timeout(8000) });
              const jj = await rr.json().catch(() => null);
              if (rr.ok && jj && typeof jj.balance === 'number') {
                prof.acu = jj.balance; localStorage.setItem('jx.profile', JSON.stringify(prof));
                $('wAcu').textContent = jj.balance.toLocaleString();
                return;
              }
              alert((jj && jj.error) || 'Refill was refused.');
            } catch (err) { alert('Could not reach the server — try again in a moment.'); }
            return;
          }
          // offline demo only: no server wallet exists, so no real credit is implied
          prof.acu = 2000; localStorage.setItem('jx.profile', JSON.stringify(prof));
          $('wAcu').textContent = '2,000';
        });
      }
    }
  } catch (e) { /* no local profile */ }
};
/* REAL balances only: the server wallet is authoritative when it exists;
   earnings stay £0.00 until actual marketplace sales settle. */
(function () {
  let prof = {};
  try { prof = JSON.parse(localStorage.getItem('jx.profile') || '{}'); } catch (e) {}
  if (prof.serverWalletId) {
    $('wWid').style.display = 'block';
    $('wWidCode').textContent = prof.serverWalletId;
    $('wWidCopy').addEventListener('click', (e) => {
      e.preventDefault();
      try { navigator.clipboard.writeText(prof.serverWalletId); $('wWidCopy').textContent = '✓ copied'; setTimeout(() => { $('wWidCopy').textContent = 'copy'; }, 1500); } catch (err) {}
    });
    (window.jxAuthHeaders ? window.jxAuthHeaders() : Promise.resolve({})).then((auth) => fetch(API + '/api/wallet-init', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, auth),
      body: JSON.stringify({ walletId: prof.serverWalletId, email: prof.email || undefined, name: prof.displayName || prof.handle || undefined , ref: (window.jxRef&&window.jxRef())}), signal: AbortSignal.timeout(8000) }))
      .then(r => r.json()).then(j => {
        if (j && j.mode === 'live') {
          $('wAcu').textContent = Number(j.balance).toLocaleString();
          try { const pp = JSON.parse(localStorage.getItem('jx.profile') || '{}'); pp.acu = Number(j.balance); localStorage.setItem('jx.profile', JSON.stringify(pp)); } catch (e) {}
          const CAT_LABEL = { tester: '🧪 tester', purchased: 'purchased', standard: 'account' };
          $('wAcuCat').textContent = (CAT_LABEL[j.category] || j.category) + ' · server-verified';
          if (j.plan && j.plan !== 'explorer') {
            $('wAcuCat').innerHTML += ' · plan: <b style="color:var(--signal)">' + String(j.plan).replace('_', ' ') + '</b>';
          } else {
            $('wAcuCat').innerHTML += ' · <a href="pricing.html" style="color:var(--signal)">choose a plan</a>';
          }
          applyLocalAcu(true, j.category); // server balance wins; this just adds the tester refill link
        } else applyLocalAcu();
      }).catch(() => applyLocalAcu());
  } else { applyLocalAcu(); }
})();
})();
