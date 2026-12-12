(function () {
  var API = (window.JOSHRIX_API_BASE || '');
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]; }); };
  var profile = {}; try { profile = JSON.parse(localStorage.getItem('jx.profile') || '{}'); } catch (e) {}
  var wallet = profile.serverWalletId || '';

  var TOOLS = [
    { id: 'social_posts',  kind: 'gen', name: 'Social post generator',   desc: 'Five ready-to-post messages for X, Instagram, Facebook and LinkedIn.' },
    { id: 'game_advert',   kind: 'gen', name: 'Game advert creator',     desc: 'Paid-ad copy in search, social and display formats, plus your strongest angles.' },
    { id: 'email_campaign',kind: 'gen', name: 'Email campaign generator',desc: 'A three-email launch sequence: announce, prove, last call.' },
    { id: 'landing_page',  kind: 'gen', name: 'Landing page builder',    desc: 'Hero, sections, FAQ and meta tags for a one-page pitch.' },
    { id: 'hashtags',      kind: 'gen', name: 'Hashtag generator',       desc: 'Broad, niche and branded sets per platform — and which to avoid.' },
    { id: 'video_script',  kind: 'gen', name: 'Video script generator',  desc: 'Two short-video scripts with hooks, beats and captions.' },
    { id: 'performance',   kind: 'adv', name: 'Performance recommendations', desc: 'Reads your real play counts and says what to do next.' },
    { id: 'audience',      kind: 'adv', name: 'Audience optimisation',   desc: 'Who is actually playing, and where to find more of them.' },
    { id: 'posting_time',  kind: 'adv', name: 'Best posting time',       desc: 'Timing advice, labelled by whether it comes from your data or general norms.' }
  ];
  var picked = null;

  $('tools').innerHTML = TOOLS.map(function (t) {
    return '<button class="gtool" data-id="' + t.id + '" aria-pressed="false">' +
      '<span class="kind ' + t.kind + '">' + (t.kind === 'gen' ? 'Generator' : 'Advisor') + '</span>' +
      '<b>' + esc(t.name) + '</b><span>' + esc(t.desc) + '</span></button>';
  }).join('') +
  '<a class="gtool" href="dashboard.html" style="display:block;text-decoration:none;color:inherit">' +
    '<span class="kind adv">Advisor</span><b>Campaign analytics</b><span>Your full play history, per game — on the dashboard.</span></a>';

  Array.prototype.forEach.call(document.querySelectorAll('.gtool[data-id]'), function (b) {
    b.addEventListener('click', function () {
      picked = b.dataset.id;
      Array.prototype.forEach.call(document.querySelectorAll('.gtool[data-id]'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      var t = TOOLS.filter(function (x) { return x.id === picked; })[0];
      $('toolHead').innerHTML = '<b style="font-size:1.05rem">' + esc(t.name) + '</b><p style="color:var(--muted,#9d9db3);font-size:.88rem;margin:.3rem 0 0">' + esc(t.desc) + '</p>';
      $('form').style.display = 'block';
      $('out').style.display = 'none';
      $('form').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  });

  // real numbers
  if (wallet) {
    fetch(API + '/api/growth-analytics', { headers: { 'x-wallet-id': wallet } })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.summary) return;
        var s = j.summary;
        $('stats').innerHTML =
          stat(s.published, 'games published') + stat(s.totalPlays, 'total plays') +
          stat(s.averagePlaysPerPublishedGame, 'avg plays / game') + stat(s.gamesWithNoPlaysYet, 'never played') +
          stat(s.awaitingReview, 'awaiting review');
        if (j.honesty) { $('analyticsNote').style.display = 'block'; $('analyticsNote').textContent = j.honesty; }
        $('notMeasured').innerHTML = (j.notMeasured || []).map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('');
        var opts = '<option value="">— all my games —</option>' + (j.games || []).map(function (g) {
          return '<option value="' + esc(g.id) + '">' + esc(g.title) + ' (' + g.plays + ' plays)</option>';
        }).join('');
        $('gGame').innerHTML = opts;
      }).catch(function () { $('stats').innerHTML = stat('—', 'numbers unavailable'); });
  } else {
    $('stats').innerHTML = stat(0, 'games published') + stat(0, 'total plays');
    $('gGame').innerHTML = '<option value="">— no games yet —</option>';
  }
  function stat(v, label) { return '<div class="stat"><b>' + esc(v) + '</b><span>' + esc(label) + '</span></div>'; }

  $('gRun').addEventListener('click', function () {
    if (!picked) return;
    var btn = $('gRun'); btn.disabled = true; btn.textContent = 'Working…';
    $('out').style.display = 'block';
    $('out').innerHTML = '<p style="color:var(--muted,#9d9db3)">The Growth Agent is writing…</p>';
    fetch(API + '/api/growth', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tool: picked, walletId: wallet, gameId: $('gGame').value || undefined,
        brief: $('gBrief').value, audience: $('gAud').value, tone: $('gTone').value, language: $('gLang').value
      })
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        btn.disabled = false; btn.textContent = '✦ Generate';
        if (!res.ok) { $('out').innerHTML = '<p style="color:#fca5a5">⚠ ' + esc(res.j && res.j.error || 'Request failed') + '</p>'; return; }
        render(res.j);
      }).catch(function () {
        btn.disabled = false; btn.textContent = '✦ Generate';
        $('out').innerHTML = '<p style="color:#fca5a5">⚠ Could not reach the Growth Engine. Nothing was charged.</p>';
      });
  });

  function copyBtn(text) {
    return '<button class="copy" data-copy="' + esc(text) + '">copy</button>';
  }

  function render(j) {
    if (j.insufficientData) {
      $('out').innerHTML = '<div class="honest"><b>' + esc(j.headline) + '</b><ul class="nm" style="margin:.5rem 0 0">' +
        (j.guidance || []).map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ul></div>' +
        '<p style="font-size:.82rem;color:var(--muted,#9d9db3)">' + esc(j.note || '') + '</p>';
      return;
    }
    var r = j.result || {}, h = '';
    if (r.posts) h += '<h3>Ready to post</h3>' + r.posts.map(function (p) {
      return '<div class="card">' + copyBtn(p.text) + '<div class="plat">' + esc(p.platform) + '</div><p>' + esc(p.text) + '</p>' +
        (p.hashtags && p.hashtags.length ? '<div class="tags">' + p.hashtags.map(function (t) { return '<span class="tag">#' + esc(t) + '</span>'; }).join('') + '</div>' : '') + '</div>';
    }).join('');
    if (r.ads) h += '<h3>Advert copy</h3>' + r.ads.map(function (a) {
      return '<div class="card">' + copyBtn(a.headline + ' — ' + a.body) + '<div class="plat">' + esc(a.format) + '</div><p><b>' + esc(a.headline) + '</b></p><p>' + esc(a.body) + '</p><p style="color:#D92D3F">' + esc(a.cta) + '</p></div>';
    }).join('');
    if (r.angles) h += '<h3>Strongest angles</h3><ul class="nm">' + r.angles.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>';
    if (r.emails) h += '<h3>Email sequence</h3>' + r.emails.map(function (e) {
      return '<div class="card">' + copyBtn(e.subject + '\n\n' + e.body) + '<div class="plat">' + esc(e.send) + '</div><p><b>' + esc(e.subject) + '</b></p><p style="color:var(--muted,#9d9db3);font-size:.85rem">' + esc(e.preheader) + '</p><p>' + esc(e.body) + '</p></div>';
    }).join('');
    if (r.hero) h += '<h3>Landing page</h3><div class="card">' + copyBtn(r.hero.headline + '\n' + r.hero.subhead) +
      '<p><b>' + esc(r.hero.headline) + '</b></p><p>' + esc(r.hero.subhead) + '</p><p style="color:#D92D3F">' + esc(r.hero.cta) + '</p></div>' +
      (r.sections || []).map(function (s) { return '<div class="card"><p><b>' + esc(s.heading) + '</b></p><p>' + esc(s.body) + '</p></div>'; }).join('');
    if (r.sets) h += '<h3>Hashtags</h3>' + r.sets.map(function (s) {
      return '<div class="card"><div class="plat">' + esc(s.platform) + '</div>' +
        ['broad', 'niche', 'branded'].map(function (k) {
          return (s[k] && s[k].length) ? '<p style="font-size:.78rem;color:var(--muted,#9d9db3);margin-top:.5rem">' + k + '</p><div class="tags">' + s[k].map(function (t) { return '<span class="tag">#' + esc(t) + '</span>'; }).join('') + '</div>' : '';
        }).join('') + '</div>';
    }).join('') + (r.avoid && r.avoid.length ? '<h3>Avoid these</h3><ul class="nm">' + r.avoid.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') + '</ul>' : '');
    if (r.scripts) h += '<h3>Video scripts</h3>' + r.scripts.map(function (s) {
      return '<div class="card"><div class="plat">' + esc(s.length) + '</div><p><b>Hook:</b> ' + esc(s.hook) + '</p>' +
        (s.beats || []).map(function (b) { return '<p><b>' + esc(b.t) + '</b> — ' + esc(b.visual) + '<br><i>' + esc(b.voice) + '</i></p>'; }).join('') +
        '<p style="color:#D92D3F">' + esc(s.cta) + '</p><p style="font-size:.85rem;color:var(--muted,#9d9db3)">' + esc(s.caption) + '</p></div>';
    }).join('');
    if (r.headline) h += '<h3>' + esc(r.headline) + '</h3>';
    if (r.reading) h += '<ul class="nm">' + r.reading.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    if (r.actions) h += '<h3>Do this next</h3>' + r.actions.map(function (a) {
      return '<div class="card"><p><b>' + esc(a.do) + '</b></p><p>' + esc(a.why) + '</p><p style="font-size:.78rem;color:var(--muted,#9d9db3)">effort: ' + esc(a.effort) + '</p></div>';
    }).join('');
    if (r.likelyAudience) h += '<h3>Who is playing</h3><div class="card"><p>' + esc(r.likelyAudience) + '</p></div>';
    if (r.signals) h += '<h3>Signals in your data</h3><ul class="nm">' + r.signals.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    if (r.unknowns) h += '<div class="honest"><b>What cannot be known from platform data alone</b><ul class="nm" style="margin:.4rem 0 0">' + r.unknowns.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
    if (r.channels) h += '<h3>Where to find more players</h3>' + r.channels.map(function (c) {
      return '<div class="card"><p><b>' + esc(c.channel) + '</b></p><p>' + esc(c.why) + '</p><p style="color:#D92D3F">' + esc(c.firstStep) + '</p></div>';
    }).join('');
    if (r.basis) h += '<div class="honest">' + esc(r.basis) + '</div>';
    if (r.recommendations) h += '<h3>Posting windows</h3>' + r.recommendations.map(function (x) {
      return '<div class="card"><div class="plat">' + esc(x.platform) + '</div><p><b>' + esc(x.window) + '</b></p><p style="font-size:.8rem;color:var(--muted,#9d9db3)">source: ' + esc(x.source) + ' · confidence: ' + esc(x.confidence) + '</p></div>';
    }).join('');
    if (r.howToImprove) h += '<h3>Get real timing data</h3><ul class="nm">' + r.howToImprove.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    if (r.faq) h += '<h3>FAQ</h3>' + r.faq.map(function (f) { return '<div class="card"><p><b>' + esc(f.q) + '</b></p><p>' + esc(f.a) + '</p></div>'; }).join('');

    if (!h) h = '<pre style="white-space:pre-wrap;font-size:.82rem;color:var(--muted,#9d9db3)">' + esc(JSON.stringify(r, null, 2)) + '</pre>';
    h += '<p style="font-size:.8rem;color:var(--muted,#9d9db3);margin-top:1.2rem;border-top:1px solid var(--stroke,#26263a);padding-top:.8rem">' +
      'Charged <b>' + esc(j.charged) + ' ACUs</b>' + (typeof j.balanceAfter === 'number' ? ' · balance ' + esc(j.balanceAfter) : '') +
      '. Written for ' + esc(j.basedOn && j.basedOn.game || 'your games') + '. Always read it before you publish it — you are the editor.</p>';
    $('out').innerHTML = h;
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.copy') : null;
    if (!b) return;
    navigator.clipboard.writeText(b.dataset.copy || '').then(function () {
      var o = b.textContent; b.textContent = '✓ copied'; setTimeout(function () { b.textContent = o; }, 1400);
    }).catch(function () {});
  });
})();
