(function(){
  var API = (window.JOSHRIX_API_BASE || '');
  var qs = new URLSearchParams(location.search);
  // id arrives via the /play/:id rewrite (?id=) or a direct /play/<id> path
  var id = qs.get('id') || (location.pathname.match(/\/play\/([A-Za-z0-9-]+)/) || [])[1] || '';
  var preview = qs.get('preview') === '1';
  if (qs.get('embed') === '1') document.body.classList.add('embed');
  var $ = function(x){ return document.getElementById(x); };
  var sid = 'ps-' + Math.random().toString(36).slice(2, 12);

  // Games run in a sandboxed, opaque-origin iframe (real isolation). That origin
  // THROWS a SecurityError on any localStorage access, which silently blanks a
  // game that touches storage; and a runtime JS error otherwise renders a blank
  // screen with no clue why. prepGameHtml injects, before the game's own script,
  // an in-memory storage shim and an on-screen error reporter so neither fails silently.
  var JX_GAME_SHIM = "<style>html,body{height:100%;margin:0}<\/style><script>(function(){try{window.localStorage.getItem('_jx');}catch(e){var mk=function(){var m={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null;},setItem:function(k,v){m[k]=String(v);},removeItem:function(k){delete m[k];},clear:function(){m={};},key:function(i){return Object.keys(m)[i]||null;},get length(){return Object.keys(m).length;}};};try{Object.defineProperty(window,'localStorage',{value:mk(),configurable:true});}catch(_){}try{Object.defineProperty(window,'sessionStorage',{value:mk(),configurable:true});}catch(_){}}var shown=false;function overlay(msg){if(shown)return;shown=true;var d=document.createElement('div');d.id='__jxerr';d.setAttribute('style','position:fixed;left:0;right:0;bottom:0;z-index:2147483647;font:12px/1.5 system-ui,sans-serif;background:rgba(20,6,6,.96);color:#fca5a5;padding:10px 14px;border-top:2px solid #ef4444;max-height:55%;overflow:auto;white-space:pre-wrap;word-break:break-word');d.textContent='\\u26a0 '+msg;(document.body||document.documentElement).appendChild(d);}window.addEventListener('error',function(e){overlay('Runtime error: '+(e.message||'Script error')+(e.lineno?(' (line '+e.lineno+')'):''));});window.addEventListener('unhandledrejection',function(e){overlay('Unhandled promise rejection: '+((e.reason&&(e.reason.message||e.reason))||'unknown'));});var deadStartArmed=false;document.addEventListener('click',function(ev){if(deadStartArmed)return;var el=ev.target&&ev.target.closest?ev.target.closest('button,[role=button],input,a,div,span'):null;if(!el)return;var t=((el.textContent||el.value||'')+'').trim().toLowerCase();if(t.length>48||!/start|play|begin|adventure|commencer|jouer|go!/.test(t))return;var cover=null,n=el;while(n&&n!==document.body){var r=n.getBoundingClientRect?n.getBoundingClientRect():null;if(r&&r.width>=innerWidth*0.8&&r.height>=innerHeight*0.55)cover=n;n=n.parentElement;}if(!cover)return;deadStartArmed=true;setTimeout(function(){deadStartArmed=false;var cs=getComputedStyle(cover),r2=cover.getBoundingClientRect();if(cs.display==='none'||cs.visibility==='hidden'||r2.height<innerHeight*0.5)return;['keydown','keyup'].forEach(function(type){[' ','Enter'].forEach(function(k){var e2=new KeyboardEvent(type,{key:k,code:k===' '?'Space':'Enter',bubbles:true});document.dispatchEvent(e2);window.dispatchEvent(e2);});});setTimeout(function(){var cs3=getComputedStyle(cover),r3=cover.getBoundingClientRect();if(cs3.display!=='none'&&r3.height>innerHeight*0.5){cover.style.transition='opacity .3s';cover.style.opacity='0';setTimeout(function(){cover.style.display='none';},320);}},600);},900);},true);function diag(){var cs=document.getElementsByTagName('canvas'),big=null,area=-1;for(var i=0;i<cs.length;i++){var a=cs[i].width*cs[i].height;if(a>area){area=a;big=cs[i];}}if(!cs.length){overlay('This build drew no <canvas> \\u2014 nothing to render.');return;}if(big.width===0||big.height===0||big.clientWidth===0||big.clientHeight===0){overlay('Game canvas has no size (drawing '+big.width+'\\u00d7'+big.height+', shown '+big.clientWidth+'\\u00d7'+big.clientHeight+').');}}if(document.readyState==='complete')setTimeout(diag,2500);else window.addEventListener('load',function(){setTimeout(diag,2500);});})();<\/script>";
  function prepGameHtml(html){
    if (!html) return html;
    var i = html.search(/<head[^>]*>/i);
    if (i !== -1) { var end = html.indexOf('>', i) + 1; return html.slice(0, end) + JX_GAME_SHIM + html.slice(end); }
    var h = html.search(/<html[^>]*>/i);
    if (h !== -1) { var e2 = html.indexOf('>', h) + 1; return html.slice(0, e2) + JX_GAME_SHIM + html.slice(e2); }
    return JX_GAME_SHIM + html;
  }

  function track(event, props){
    try {
      fetch(API + '/api/telemetry', { method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ events: [{ event: event, ts: Date.now(), sessionId: sid, gameId: id || undefined, props: props || {} }] }) });
    } catch(e){}
  }
  function showMsg(text, spinning){
    $('frameMsg').innerHTML = (spinning ? '<div class="spin" aria-hidden="true"></div>' : '') + '<p>' + text + '</p>' +
      '<a class="btn btn-primary btn-sm" href="/studio.html">⚒ Forge your own world</a>';
  }
  function pill(cls, label){ var p = $('gPill'); p.hidden = false; p.className = 'pill ' + cls; p.textContent = label; }

  if (!id) { $('gTitle').textContent = 'No game selected'; showMsg('This link is missing a game id. Head to the Studio and forge one!', false); return; }

  // The wallet id proves who is asking: it is how the server recognises the
  // creator previewing their own unapproved build, and how it recognises a buyer
  // who owns a paid world. ?w= wins so a creator's preview link still works when
  // opened in a browser that is not signed in.
  var pw = qs.get('w') || (function(){
    try { return (JSON.parse(localStorage.getItem('jx.profile') || '{}').serverWalletId) || ''; } catch (e) { return ''; }
  })();
  fetch(API + '/api/game-html?id=' + encodeURIComponent(id) + (preview ? '&preview=1' : ''), pw ? { headers: { 'x-wallet-id': pw } } : undefined)
    .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, status: r.status, j: j }; }); })
    .then(function(res){
      var g = res.j || {};
      if (!res.ok) {
        $('gTitle').textContent = res.status === 404 ? 'World not found' : 'World unavailable';
        showMsg(g.error || 'This game could not be loaded right now.', false);
        return;
      }
      document.title = (g.title || 'Play') + ' — JOSHRIX Studio';
      $('gTitle').textContent = g.title || 'Untitled world';
      // A real play, not a link click: this only runs once the game record came
      // back from the server, so a 404 or a dead link is never counted as one.
      try { JX.track('play_game', { id: id, title: g.title || '' }); } catch (e) {}
      if (g.summary) $('gSummary').textContent = g.summary;
      if (typeof g.plays === 'number' && g.status === 'approved') $('gPlays').textContent = '▶ ' + g.plays.toLocaleString() + ' plays';

      if (g.status === 'approved') pill('live', '● Live');
      else if (g.status === 'pending_review') pill('review', preview ? '◐ Preview — in review' : '◐ In review');
      else pill('rejected', '✕ Not approved');

      if (g.html) {
        var f = document.createElement('iframe');
        f.setAttribute('sandbox', 'allow-scripts allow-pointer-lock allow-forms');
        f.setAttribute('title', g.title || 'JOSHRIX game');
        f.setAttribute('allow', 'autoplay; fullscreen');
        f.srcdoc = prepGameHtml(g.html);
        $('frameCard').innerHTML = '';
        $('frameCard').appendChild(f);
        var fsBtn = $('btnFull');
        fsBtn.hidden = false;
        fsBtn.addEventListener('click', function(){
          var card = $('frameCard');
          if (document.fullscreenElement) { document.exitFullscreen(); return; }
          (card.requestFullscreen || card.webkitRequestFullscreen || function(){}).call(card);
        });
        document.addEventListener('fullscreenchange', function(){
          fsBtn.textContent = document.fullscreenElement ? '✕ Exit Fullscreen' : '⛶ Fullscreen';
        });
        track('play.session_start', { status: g.status, preview: preview });
      } else if (g.locked) {
        // Paid world, and this viewer does not own it. The server sends the
        // price but never the game — so this panel is a shopfront, not a lock
        // that JavaScript could be talked out of.
        var price = typeof g.priceMinor === 'number' ? '£' + (g.priceMinor / 100).toFixed(2) : '';
        $('frameMsg').innerHTML =
          '<p><strong>' + (price ? price + ' — ' : '') + 'buy once, play anywhere.</strong></p>' +
          '<p>' + (g.note || 'This world is on sale.') + '</p>' +
          '<a class="btn btn-primary btn-sm" href="' + (g.buyUrl || '/marketplace.html') + '">Buy this world</a> ' +
          '<a class="btn btn-sm" href="/studio.html">⚒ Forge your own</a>';
        pill('review', price ? '🔒 ' + price : '🔒 On sale');
        track('play.locked', { priceMinor: g.priceMinor || 0 });
      } else if (g.status === 'pending_review') {
        showMsg('This world is in moderation review. It goes live at this link the moment it\'s approved — check back soon.', false);
      } else {
        showMsg('This world was not approved for public play.', false);
      }

      var share = $('btnShare');
      share.hidden = false;
      share.addEventListener('click', function(){
        var url = location.origin + '/play/' + id;
        (navigator.share ? navigator.share({ title: g.title || 'JOSHRIX game', url: url }).catch(function(){}) :
          navigator.clipboard.writeText(url).then(function(){ share.textContent = '✓ Link copied'; setTimeout(function(){ share.textContent = '⤴ Share'; }, 1600); }));
        track('share.link_copied', {});
      });
    })
    .catch(function(){
      $('gTitle').textContent = 'Connection problem';
      showMsg('Could not reach the JOSHRIX servers. Check your connection and refresh.', false);
    });
})();
