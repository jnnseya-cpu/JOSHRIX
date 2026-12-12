(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* The starfield, the meteor spawner and the cursor glow that lived here are
     gone. The design system had set #stars, .aurora and #cursorGlow to
     display:none, but this script kept building 220 star objects, running a
     requestAnimationFrame loop over them for the life of every session and
     holding two mousemove listeners open — all of it painting into a canvas
     nobody could see. Hiding the element does not stop the work. */

  /* ---- card hover position (still drawn: the cards use it) ---- */
  document.querySelectorAll('.card').forEach(card => {
    card.addEventListener('mousemove', e => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });

  /* ---- scroll reveal ---- */
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));

  /* ---- animated stat counters ----
     Only elements carrying data-count animate. The £0.32 figure is a price and
     is written out in the markup: counting up to a currency value reads as a
     slot machine, and +el.dataset.count on an element without the attribute is
     NaN, which is how a real number becomes the text "NaN" on a live page. */
  const fmt = n => n >= 1000 ? n.toLocaleString('en-GB') : String(n);
  const so = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    so.unobserve(e.target);
    const el = e.target, target = +el.dataset.count, suf = el.dataset.suffix || '', pre = el.dataset.prefix || '';
    if (reduced) { el.textContent = pre + fmt(target) + suf; return; }
    const t0 = performance.now(), dur = 1400;
    (function step(now) {
      const p = Math.min((now - t0) / dur, 1);
      el.textContent = pre + fmt(Math.round(target * (1 - Math.pow(1 - p, 4)))) + suf;
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }), { threshold: 0.6 });
  document.querySelectorAll('.stat .num[data-count]').forEach(el => so.observe(el));

  /* ---- the hero's playable game ----
     The poster is a real captured frame; the iframe is only created on click,
     so visiting the page does not download a game engine and three megabytes of
     models for someone who is just reading. */
  const frame = document.getElementById('playFrame');
  const poster = document.getElementById('playPoster');
  const posterImg = document.getElementById('playPosterImg');
  const title = document.getElementById('playTitle');
  const NAMES = { 'midnight-post': 'Midnight Post', 'dino-island': 'Dino Island', 'wonderverse': 'WonderVerse' };

  function play(id) {
    const f = document.createElement('iframe');
    f.src = 'games/' + id + '.html';
    f.title = NAMES[id] + ' — a game running on the JOSHRIX 3D runtime';
    f.allow = 'autoplay; fullscreen; gamepad';
    frame.innerHTML = '';
    frame.appendChild(f);
    frame.dataset.playing = id;
  }

  if (poster) poster.addEventListener('click', () => play(poster.dataset.game));

  document.querySelectorAll('.play-switch button').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.game;
      document.querySelectorAll('.play-switch button')
        .forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      /* Switching while a game is running swaps the running game. Switching
         before that only re-dresses the poster, so a visitor can look at all
         three without loading any of them. */
      if (frame.dataset.playing) { play(id); return; }
      poster.dataset.game = id;
      posterImg.src = 'assets/posters/' + id + '.webp';
      posterImg.alt = 'A frame from ' + btn.dataset.title + ', running on the JOSHRIX 3D runtime.';
      title.textContent = btn.dataset.title;
    });
  });

})();
