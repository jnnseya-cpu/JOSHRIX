(function(){
  var API = window.JOSHRIX_API_BASE || '';
  var esc = function(s){ return String(s == null ? '' : s).replace(/[<>&"]/g, function(c){ return ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'})[c]; }); };
  var money = function(minor){ return '£' + (minor / 100).toFixed(2); };
  var profile = function(){ try { return JSON.parse(localStorage.getItem('jx.profile') || '{}'); } catch (e) { return {}; } };

  if (/[?&]purchase=cancelled/.test(location.search)) {
    var n = document.createElement('p');
    n.className = 'lede'; n.style.color = 'var(--muted)';
    n.textContent = 'Purchase cancelled — nothing was charged.';
    document.getElementById('mkSale').before(n);
  }

  /* BUY. The button sends only the listing id: the price, the seller and the
     commission all come from the listing server-side, so nothing a browser can
     edit changes what is charged or who is paid. */
  function buy(id, btn){
    var p = profile();
    btn.disabled = true; btn.textContent = 'Opening checkout…';
    /* begin_checkout, not purchase: the money is not taken until Stripe
       settles, and counting an intent as a sale inflates the ad platform's
       optimisation with buyers who never paid. */
    try { JX.track('begin_checkout', { id: id }); } catch (e) {}
    fetch(API + '/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listingId: id, method: 'card', buyerWalletId: p.serverWalletId || undefined, buyerEmail: p.email || undefined }) })
      .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
      .then(function(res){
        if (res.ok && res.j.checkoutUrl) { location.href = res.j.checkoutUrl; return; }
        btn.disabled = false; btn.textContent = 'Try again';
        alert(res.j.error || 'Checkout is unavailable right now.');
      })
      .catch(function(){ btn.disabled = false; btn.textContent = 'Try again'; alert('Could not reach the server.'); });
  }

  fetch(API + '/api/arcade').then(function(r){ return r.json(); }).then(function(j){
    var games = j.games || [];
    var sale = games.filter(function(x){ return x.priceMinor; });
    var free = games.filter(function(x){ return !x.priceMinor; });

    var saleEl = document.getElementById('mkSale');
    saleEl.innerHTML = sale.length ? sale.slice(0, 9).map(function(x, i){
      return '<div class="card reveal in"><span class="tag">FOR SALE</span><h3>' + esc(x.title) + '</h3>'
        + '<p>' + esc(x.summary || 'A world forged on JOSHRIX.') + '</p>'
        + '<div class="price-row" style="display:flex;justify-content:space-between;align-items:center;margin-top:1rem">'
        + '<b style="font-family:var(--mono);font-size:1.15rem">' + money(x.priceMinor) + '</b>'
        + '<span><a href="' + esc(x.playUrl) + '" style="color:var(--signal);margin-right:.9rem">▶ Try it</a>'
        + '<button class="btn btn-primary btn-sm mkBuy" data-i="' + i + '">Buy</button></span></div></div>';
    }).join('') : '<p style="color:var(--muted)">No worlds are on sale yet. Creators set a price on their <a href="dashboard.html" style="color:var(--signal)">dashboard</a>.</p>';
    saleEl.querySelectorAll('.mkBuy').forEach(function(b){
      b.addEventListener('click', function(){ buy(sale[b.dataset.i].id, b); });
    });

    document.getElementById('mkGrid').innerHTML = free.length ? free.slice(0, 9).map(function(x){
      return '<a class="card reveal in" style="text-decoration:none;color:inherit" href="' + esc(x.playUrl) + '"><span class="tag">LIVE GAME</span><h3>' + esc(x.title) + '</h3><p>' + esc(x.summary || 'A world forged on JOSHRIX.') + '</p><p style="margin-top:.8rem"><b style="font-family:var(--mono);font-size:1rem">▶ ' + Number(x.plays || 0).toLocaleString() + ' plays · FREE</b></p></a>';
    }).join('') : '<p style="color:var(--muted)">The first approved games land here the moment moderation clears them — <a href="studio.html" style="color:var(--signal)">forge yours</a>.</p>';
  }).catch(function(){
    document.getElementById('mkSale').innerHTML = '<p style="color:var(--muted)">Could not load listings — refresh to retry.</p>';
    document.getElementById('mkGrid').innerHTML = '<p style="color:var(--muted)">Could not load live games — refresh to retry.</p>';
  });
})();
