(function () {
  /* REAL data only — every number on this dashboard comes from the account
     profile or the platform database. Zero is shown as zero. */
  const p = jxStore.get();
  const $ = (id) => document.getElementById(id);
  const API = (window.JOSHRIX_API_BASE || '');
  if (p.accountType === 'admin') { location.replace('admin.html'); return; }
  const who = p.handle || (p.displayName ? '@' + p.displayName.split(' ')[0].toLowerCase() : '@operator');
  $('dashWho').textContent = who;

  const esc = (s) => String(s == null ? '' : s).replace(/[<>&"]/g, (c) => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]);

  // ACU balance: live from the server wallet when it exists, else the local profile
  const showAcu = (n, note) => {
    $('mAcuBal').textContent = Number(n || 0).toLocaleString();
    $('mAcuBar').style.width = Math.min(100, (n / 2000) * 100) + '%';
    if (note) $('mAcuRead').innerHTML = note + ' · <a href="wallet.html">WALLET</a>';
  };
  showAcu(p.acu || 0, p.testerAcuGranted ? '🧪 TESTER GRANT' : '');
  if (p.serverWalletId) {
    (window.jxAuthHeaders ? window.jxAuthHeaders() : Promise.resolve({})).then((auth) => fetch(API + '/api/wallet-init', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, auth),
      body: JSON.stringify({ walletId: p.serverWalletId , ref: (window.jxRef&&window.jxRef())}), signal: AbortSignal.timeout(8000) }))
      .then(r => r.json()).then(j => {
        if (j && j.mode === 'live') {
          const CAT = { tester: '🧪 TESTER', purchased: 'PURCHASED', standard: 'ACCOUNT' };
          showAcu(j.balance, (CAT[j.category] || String(j.category).toUpperCase()) + ' · SERVER-VERIFIED');
          jxStore.save({ acu: Number(j.balance) });   // re-sync the local copy so every page agrees
        }
      }).catch(() => {});
  }

  // My Games: the creator's real forged games
  const body = $('myGamesBody');
  const PILL = { approved: '<span class="pill green">● LIVE</span>', pending_review: '<span class="pill amber">◐ IN REVIEW</span>', rejected: '<span class="pill" style="color:#f87171">✕ REJECTED</span>' };
  const emptyRow = '<tr><td colspan="6" style="color:var(--muted)">No games yet — <a href="studio.html" style="color:var(--signal)">forge your first world</a>. It appears here the moment you publish.</td></tr>';
  if (!p.serverWalletId) { body.innerHTML = emptyRow; }
  else {
    fetch(API + '/api/my-games', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ walletId: p.serverWalletId}), signal: AbortSignal.timeout(8000) })
      .then(r => r.json()).then(j => {
        const games = (j && j.games) || [];
        $('mGames').textContent = games.length;
        $('mGamesBar').style.width = Math.min(100, games.length * 10) + '%';
        if (games.length) {
          const live = games.filter(g => g.status === 'approved').length;
          const rev = games.filter(g => g.status === 'pending_review').length;
          $('mGamesRead').textContent = live + ' LIVE · ' + rev + ' IN REVIEW';
        }
        $('mPlays').textContent = Number((j && j.totalPlays) || 0).toLocaleString();
        $('mPlaysBar').style.width = Math.min(100, ((j && j.totalPlays) || 0) / 5) + '%';
        body.innerHTML = games.length ? games.map((g, i) =>
          '<tr><td><b>' + esc(g.title) + '</b></td><td>' + (PILL[g.status] || esc(g.status)) + '</td>'
          + '<td>' + Number(g.plays || 0).toLocaleString() + '</td>'
          + '<td>' + (g.createdAt ? new Date(g.createdAt).toLocaleDateString() : '—') + '</td>'
          + '<td style="white-space:nowrap">£<input class="gPrice" data-i="' + i + '" type="number" min="0.50" step="0.01" value="'
            + (g.priceMinor ? (g.priceMinor / 100).toFixed(2) : '') + '" placeholder="—" '
            + 'aria-label="Sale price for ' + esc(g.title) + ' in pounds" '
            + 'style="width:72px;background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:6px;padding:.3rem .4rem;color:inherit;font-family:var(--mono)">'
            + ' <button class="gSave" data-i="' + i + '" style="background:none;border:0;color:var(--signal);cursor:pointer;font:inherit;font-size:.85rem">save</button>'
            + '<div class="gMsg" data-i="' + i + '" style="font-size:.72rem;color:var(--muted);margin-top:.15rem"></div></td>'
          + '<td><a href="' + esc(g.status === 'approved' ? g.playUrl : g.previewUrl) + '" target="_blank" rel="noopener" style="color:var(--signal)">▶ ' + (g.status === 'approved' ? 'Play' : 'Preview') + '</a></td></tr>'
        ).join('') : emptyRow;

        /* PRICING. The creator types pounds; the server is told pence and is the
           only thing that decides whether the price is allowed, what commission
           applies, and what they keep. Blank means "not for sale". */
        body.querySelectorAll('.gSave').forEach(btn => btn.addEventListener('click', () => {
          const i = btn.dataset.i, g = games[i];
          const input = body.querySelector('.gPrice[data-i="' + i + '"]');
          const msg = body.querySelector('.gMsg[data-i="' + i + '"]');
          const raw = input.value.trim();
          const priceMinor = raw === '' ? null : Math.round(parseFloat(raw) * 100);
          if (raw !== '' && !Number.isFinite(priceMinor)) { msg.textContent = 'Enter an amount, or clear it to unlist.'; return; }
          btn.disabled = true; msg.style.color = 'var(--muted)'; msg.textContent = 'saving…';
          try { JX.track('list_game'); } catch (e) {}
          fetch(API + '/api/listing', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ walletId: p.serverWalletId, gameId: g.id, priceMinor}), signal: AbortSignal.timeout(10000) })
            .then(r => r.json().then(j => ({ ok: r.ok, j })))
            .then(({ ok, j }) => {
              btn.disabled = false;
              if (!ok) { msg.style.color = '#f87171'; msg.textContent = j.error || 'Could not save.'; return; }
              g.priceMinor = j.priceMinor;
              msg.style.color = 'var(--muted)';
              msg.textContent = j.listed
                ? 'you keep £' + (j.youKeepMinor / 100).toFixed(2) + ' — ' + j.note
                : 'not for sale';
            })
            .catch(() => { btn.disabled = false; msg.style.color = '#f87171'; msg.textContent = 'Could not reach the server.'; });
        }));
      }).catch(() => { body.innerHTML = emptyRow; });
  }
})();
