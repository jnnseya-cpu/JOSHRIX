(function () {
  "use strict";
  var BASE = "/assets/models3d/";
  var packsEl = document.getElementById("packs");
  var gridEl = document.getElementById("grid");
  var clipsEl = document.getElementById("clips");
  var pathEl = document.getElementById("path");
  var countsEl = document.getElementById("counts");
  var stage = document.getElementById("stage");
  var stageMsg = document.getElementById("stageMsg");

  /* The manifest is 750KB. Fetching it once here is what keeps this page honest:
     it shows what is actually deployed, so a missing pack shows up as a missing
     pack rather than as a page that still claims everything is fine. */
  var manifest = null, currentPack = null, mixer = null, current = null, clock = null;

  var renderer, scene, camera, key;
  function initGL() {
    if (renderer) return true;
    if (typeof THREE === "undefined") return false;
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    stage.appendChild(renderer.domElement);
    scene = new THREE.Scene();
    scene.background = new THREE.Color("#07080B");
    key = new THREE.DirectionalLight(0xfff4e2, 2.0);
    key.position.set(4, 9, 11); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    scene.add(new THREE.HemisphereLight(0xdfe4ec, 0x2b2f36, 1.9));
    var rim = new THREE.DirectionalLight(0xbfc6d2, 0.9); rim.position.set(-6, 4, -7); scene.add(rim);
    var floor = new THREE.Mesh(new THREE.CircleGeometry(6, 48),
      new THREE.MeshStandardMaterial({ color: "#15171B", roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 100);
    clock = new THREE.Clock();
    fit();
    addEventListener("resize", fit);
    (function loop() {
      requestAnimationFrame(loop);
      var dt = clock.getDelta();
      if (mixer) { try { mixer.update(dt); } catch (e) {} }
      if (current) current.rotation.y += dt * 0.5;
      try { renderer.render(scene, camera); } catch (e) {}
    })();
    return true;
  }
  function fit() {
    var w = stage.clientWidth || 640;
    var h = Math.max(340, Math.round(w * 0.56));
    renderer.setSize(w, h, false);
    renderer.domElement.style.height = h + "px";
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  var loader = null;
  /* `rel` is the manifest's own path, e.g. "packs/kenney-nature-kit/tree_oak.glb"
     or "lib/guardian.glb". Using it verbatim is what keeps this page in step with
     the library: lib/ and vehicles/ do not live under packs/, and rebuilding the
     path by hand is how a viewer starts disagreeing with what games actually load. */
  function show(rel) {
    if (!initGL()) { stageMsg.textContent = "3D is not available in this browser"; return; }
    loader = loader || new THREE.GLTFLoader();
    var noExt = rel.replace(/\.glb$/, "");
    stageMsg.style.display = "flex";
    stageMsg.textContent = "Loading " + noExt.split("/").pop() + "…";
    var url = BASE + rel;
    pathEl.textContent = noExt;
    loader.load(url, function (g) {
      if (current) { scene.remove(current); current = null; }
      mixer = null;
      var o = g.scene;
      var box = new THREE.Box3().setFromObject(o);
      var size = new THREE.Vector3(); box.getSize(size);
      // Normalise so a 6-unit mech and a 1.4-unit blob both fill the frame.
      var s = 2.6 / (Math.max(size.x, size.y, size.z) || 1);
      o.scale.setScalar(s);
      var b2 = new THREE.Box3().setFromObject(o);
      o.position.y = -b2.min.y;
      o.traverse(function (n) { if (n.isMesh || n.isSkinnedMesh) { n.castShadow = true; n.receiveShadow = true; } });
      var holder = new THREE.Group(); holder.add(o); scene.add(holder); current = holder;
      camera.position.set(0, 2.0, 5.4); camera.lookAt(0, 1.2, 0);
      buildClips(g.animations || [], o);
      stageMsg.style.display = "none";
    }, undefined, function () {
      stageMsg.style.display = "flex";
      stageMsg.textContent = "This model did not load — it may not be deployed yet";
      clipsEl.innerHTML = "";
    });
  }

  function buildClips(clips, obj) {
    clipsEl.innerHTML = "";
    if (!clips.length) {
      var n = document.createElement("span");
      n.className = "none";
      n.textContent = "No animation clips — this one is a static pose.";
      clipsEl.appendChild(n);
      return;
    }
    mixer = new THREE.AnimationMixer(obj);
    var buttons = [];
    clips.forEach(function (c, i) {
      var b = document.createElement("button");
      b.type = "button"; b.textContent = c.name;
      b.setAttribute("aria-pressed", String(i === 0));
      b.addEventListener("click", function () {
        mixer.stopAllAction();
        mixer.clipAction(c).play();
        buttons.forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
        b.setAttribute("aria-pressed", "true");
      });
      buttons.push(b); clipsEl.appendChild(b);
    });
    var first = clips.filter(function (c) { return /^idle$/i.test(c.name); })[0] || clips[0];
    mixer.clipAction(first).play();
    buttons.forEach(function (x, i) {
      x.setAttribute("aria-pressed", String(clips[i] === first));
    });
  }

  function selectPack(name) {
    currentPack = name;
    if (qEl && qEl.value && document.activeElement !== qEl) { qEl.value = ""; hintEl.textContent = ""; }
    [].forEach.call(packsEl.children, function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.pack === name));
    });
    var entry = manifest.packs[name] || {};
    var items = entry.models || [];
    var opened = false;
    gridEl.innerHTML = "";
    items.forEach(function (it, i) {
      var file = it.file.split("/").pop().replace(/\.glb$/, "");
      var b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-pressed", "false");
      b.innerHTML = "";
      b.appendChild(document.createTextNode(file.replace(/_/g, " ")));
      var em = document.createElement("em");
      em.textContent = (it.clips && it.clips.length ? it.clips.length + " clips · " : "")
        + (it.height ? it.height.toFixed(1) + "u" : "");
      b.appendChild(em);
      b.addEventListener("click", function () {
        [].forEach.call(gridEl.children, function (x) { x.setAttribute("aria-pressed", "false"); });
        b.setAttribute("aria-pressed", "true");
        show(it.file);
      });
      gridEl.appendChild(b);
      /* Open on a real character rather than base_character, which is the
         artist's untextured template and reads as a broken model to anyone
         seeing the library for the first time. */
      if (!opened && !/^base[_-]?character$/i.test(file)) {
        opened = true;
        setTimeout(function () { b.click(); }, 0);
      }
    });
  }

  /* Numbered packs (roadtile_001 …, modularbuildings_014 …) are unsearchable by
     name because the supplier never gave them one. Tagging them here means a
     search for "road" still finds them through the PACK name, which is the only
     descriptive text those files have. */
  var index = [];
  function buildIndex(m) {
    index = [];
    Object.keys(m.packs || {}).forEach(function (pack) {
      ((m.packs[pack] || {}).models || []).forEach(function (it) {
        var file = it.file.split("/").pop().replace(/\.glb$/, "");
        index.push({ pack: pack, file: file, rel: it.file, it: it,
                     hay: (file + " " + pack + " " + (it.tags || []).join(" ")).toLowerCase() });
      });
    });
  }

  var qEl = document.getElementById("q");
  var hintEl = document.getElementById("hint");

  function renderResults(term) {
    var q = term.trim().toLowerCase();
    if (!q) { hintEl.textContent = ""; if (currentPack) selectPack(currentPack); return; }
    var words = q.split(/\s+/);
    var hits = index.filter(function (e) {
      return words.every(function (w) { return e.hay.indexOf(w) >= 0; });
    });
    // Whole-word matches on the FILENAME first: searching "gun" should open with
    // machinegun and gun props, not every model in a pack whose name contains it.
    hits.sort(function (a, b) {
      var an = a.file.toLowerCase().indexOf(words[0]) >= 0 ? 0 : 1;
      var bn = b.file.toLowerCase().indexOf(words[0]) >= 0 ? 0 : 1;
      return an - bn || a.file.localeCompare(b.file);
    });
    [].forEach.call(packsEl.children, function (b) { b.setAttribute("aria-pressed", "false"); });
    hintEl.textContent = hits.length
      ? hits.length + " match" + (hits.length === 1 ? "" : "es")
      : "nothing matches " + term;
    gridEl.innerHTML = "";
    var opened = false;
    hits.slice(0, 300).forEach(function (e) {
      var b = document.createElement("button");
      b.type = "button"; b.setAttribute("aria-pressed", "false");
      b.appendChild(document.createTextNode(e.file.replace(/_/g, " ")));
      var em = document.createElement("em");
      em.textContent = e.pack.replace(/^(kenney|quaternius)-/, "")
        + (e.it.clips && e.it.clips.length ? " · " + e.it.clips.length + " clips" : "");
      b.appendChild(em);
      b.addEventListener("click", function () {
        [].forEach.call(gridEl.children, function (x) { x.setAttribute("aria-pressed", "false"); });
        b.setAttribute("aria-pressed", "true");
        show(e.rel);
      });
      gridEl.appendChild(b);
      if (!opened) { opened = true; setTimeout(function () { b.click(); }, 0); }
    });
  }

  var debounce = null;
  qEl.addEventListener("input", function () {
    clearTimeout(debounce);
    var v = qEl.value;
    debounce = setTimeout(function () { renderResults(v); }, 120);
  });

  fetch(BASE + "manifest.json").then(function (r) {
    if (!r.ok) throw new Error("manifest " + r.status);
    return r.json();
  }).then(function (m) {
    manifest = m;
    buildIndex(m);
    var names = Object.keys(m.packs || {}).sort(function (a, b) {
      // Rigged packs first — they are what a creator is usually looking for.
      var ra = /quaternius|characters/.test(a) ? 0 : 1, rb = /quaternius|characters/.test(b) ? 0 : 1;
      return ra - rb || a.localeCompare(b);
    });
    var total = 0, animated = 0;
    names.forEach(function (n) {
      var items = (m.packs[n] || {}).models || [];
      total += items.length;
      items.forEach(function (i) { if (i.clips && i.clips.length) animated++; });
      var b = document.createElement("button");
      b.type = "button"; b.dataset.pack = n; b.setAttribute("aria-pressed", "false");
      var sup = (n.match(/^(kenney|quaternius)-/) || [])[1];
      if (sup) { var q = document.createElement("q"); q.textContent = sup; b.appendChild(q); }
      b.appendChild(document.createTextNode(n.replace(/^(kenney|quaternius)-/, "")));
      var anim = items.filter(function (i) { return i.clips && i.clips.length; }).length;
      if (anim) { var em = document.createElement("b"); em.textContent = "ANIM"; b.appendChild(em); }
      var s = document.createElement("span"); s.textContent = items.length; b.appendChild(s);
      b.addEventListener("click", function () { selectPack(n); });
      packsEl.appendChild(b);
    });
    countsEl.innerHTML = "";
    [["models", total], ["packs", names.length], ["animated", animated]].forEach(function (p) {
      var b = document.createElement("b");
      var i = document.createElement("i"); i.textContent = p[1].toLocaleString();
      b.appendChild(i); b.appendChild(document.createTextNode(" " + p[0]));
      countsEl.appendChild(b);
    });
    var first = names.filter(function (n) { return /quaternius-characters/.test(n); })[0] || names[0];
    if (first) selectPack(first);
  }).catch(function (e) {
    countsEl.innerHTML = "";
    var b = document.createElement("b");
    b.textContent = "The model manifest did not load (" + e.message + ")";
    countsEl.appendChild(b);
    stageMsg.textContent = "Manifest unavailable";
  });
})();
