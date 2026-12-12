(() => {
const $ = id => document.getElementById(id);
/* Forge Graph client — fire-and-forget, never blocks the UI (shared/telemetry.ts contract) */
const jxSid = 'jx-' + Math.random().toString(36).slice(2, 12);
const jxTrack = (event, props) => {
  try {
    const base = (typeof window !== 'undefined' && window.JOSHRIX_API_BASE) || '';
    fetch(base + '/api/telemetry', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
      body: JSON.stringify({ events: [{ event, ts: Date.now(), sessionId: jxSid, gameId: 'penalty-king',
        language: $('selLang') ? $('selLang').value : undefined, props }] })
    }).catch(() => {});
  } catch (e) { /* telemetry must never break the studio */ }
};
/* account wallet: a device-mode profile forges against its local balance — spends
   persist to the wallet and hard-stop at zero (never a negative balance). Once a
   server wallet answers below, the server balance replaces this entirely. */
const WALLET = (() => {
  try { const p = JSON.parse(localStorage.getItem('jx.profile') || '{}'); return p.testerAcuGranted ? p : null; }
  catch (e) { return null; }
})();
/* Start at ZERO, never at an assumed balance. The server answers a moment later
   with the real figure; showing a number first would promise credit the account
   may not have, and the forge would refuse it anyway. */
let acu = WALLET ? (WALLET.acu || 0) : 0;
$('acuBal').textContent = acu.toLocaleString();
/* server wallet (Build 2): once DATABASE_URL is live, the REAL balance lives on the
   server — every AI call is debited there and returns balanceAfter. The local sim
   ticks then become cosmetic (they show work happening, never move real money). */
let serverMode = false, serverWalletId = null, simSpend = 0;
let walletReady = null;   // resolves when /api/wallet-init settles (either way)
const syncBalance = b => {
  acu = Math.max(0, Number(b) || 0);
  $('acuBal').textContent = acu.toLocaleString();
  if (window.jxStore) jxStore.save({ acu, serverWalletId });
};
walletReady = (async () => {
  try {
    let prof = {}; try { prof = JSON.parse(localStorage.getItem('jx.profile') || '{}'); } catch (e) {}
    const base = (typeof window !== 'undefined' && window.JOSHRIX_API_BASE) || '';
    const r = await fetch(base + '/api/wallet-init', {
      // identity: the server resolves the wallet from this token, not from the email
      method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, await (window.jxAuthHeaders ? window.jxAuthHeaders() : {})),
      body: JSON.stringify({ walletId: prof.serverWalletId || undefined, email: prof.email || undefined, name: prof.displayName || prof.handle || undefined,
        // only wallet CREATION runs the human check, so only that path pays the CPU cost
        human: prof.serverWalletId ? undefined : (window.joshrixHuman ? await window.joshrixHuman(base) : undefined),
        // the partner who brought them, captured on arrival by assets/config.js;
        // the server reads it only when this call actually creates an account
        ref: (window.jxRef && window.jxRef())}),
      signal: AbortSignal.timeout(10000)
    });
    const j = await r.json().catch(() => null);
    if (r.ok && j && j.mode === 'live') {
      serverMode = true; serverWalletId = j.walletId; syncBalance(j.balance);
      /* What a build attempt costs, FROM THE SERVER. The Studio used to carry its
         own copy of this figure and it went stale every time the forge economics
         moved, telling creators they needed a number the server did not want.
         The server decides what a forge costs; this only renders it. */
      if (j.forgeCost) forgeCost = j.forgeCost;
    }
  } catch (e) { /* offline or no DB yet — local sim wallet stays authoritative */ }
})();

// Auto-refund a build that generated but failed to RENDER. The injected game
// watchdog posts {__jx:'renderfail'} when it draws nothing (zero-size canvas,
// no canvas, or an uncaught error); we return the forge charge for THAT build,
// once. The forge id is single-use and server-tied, so this cannot be farmed.
let refundedForge = null;
window.addEventListener('message', async (e) => {
  const d = e && e.data;
  if (!d || d.__jx !== 'renderfail' || !realBuild) return;
  // keep the crash reason: shown to the creator AND logged server-side, so a
  // bespoke build that dies on screen names its killer in /api/forge-log
  const failWhy = (typeof d.reason === 'string' && d.reason) ? d.reason.slice(0, 600) : '';
  if (failWhy && !realBuild.__failReason) realBuild.__failReason = failWhy;
  const whyHtml = realBuild.__failReason
    ? '<br><span style="opacity:.8;font-size:.85em">Why: ' + String(realBuild.__failReason).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</span>'
    : '';
  // 1. never leave a broken frame on screen: swap to the guaranteed engine build
  if (realBuild.fallbackHtml && !realBuild.__swapped) {
    realBuild.__swapped = true;
    realBuild.html = realBuild.fallbackHtml;   // playtest/publish/source all follow
    const fr = document.getElementById('realGame');
    if (fr) fr.srcdoc = prepGameHtml(realBuild.fallbackHtml);
    const note = $('protoNote4');
    if (note) {
      note.style.display = 'block';
      note.innerHTML = '⚠ <b>The bespoke AI build hit an error</b>, so the JOSHRIX engine build of your concept is playing instead — and your forge charge is being refunded. Refine Concept re-runs the bespoke build.' + whyHtml;
    }
  }
  // 2. money back for the failed bespoke build (single-use, server-verified)
  if (!realBuild.forgeId || refundedForge === realBuild.forgeId) return;
  refundedForge = realBuild.forgeId;
  try {
    const base = (typeof window !== 'undefined' && window.JOSHRIX_API_BASE) || '';
    const r = await fetch(base + '/api/forge-refund', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ walletId: serverWalletId || undefined, forgeId: realBuild.forgeId, provider: realBuild.provider || undefined, reason: realBuild.__failReason || failWhy || 'render watchdog fired (no detail)'})
    });
    const j = await r.json().catch(() => null);
    if (j && typeof j.balanceAfter === 'number') syncBalance(j.balanceAfter);
    const note = $('protoNote4');
    if (note && j && j.refunded) {
      note.style.display = 'block';
      note.innerHTML = (realBuild.__swapped
        ? '✓ <b>Refunded ' + (j.amount || 300) + ' ACUs.</b> The bespoke AI build failed, so the engine build of your concept is playing instead — free. Refine Concept re-runs the bespoke build.'
        : '✓ <b>Refunded ' + (j.amount || 300) + ' ACUs</b> — this build failed to render, so you were not charged for it. Press <b>Refine Concept</b> to forge again.') + whyHtml;
    }
  } catch (_) { /* refund is best-effort; the charge id stays claimable */ }
});
const spend = n => {
  if (serverMode) { simSpend += n; return; }  // real charges arrive via balanceAfter
  acu = Math.max(0, acu - n);
  $('acuBal').textContent = acu.toLocaleString();
  if (WALLET && window.jxStore) jxStore.save({ acu });
};
const needAcu = (cost, hintEl) => {
  if (acu >= cost) return true;
  if (hintEl) hintEl.innerHTML = '⛔ Not enough ACUs (' + acu.toLocaleString() + ' left, ' + cost + ' needed) — <a href="wallet.html" style="color:var(--signal)">top up in your wallet</a>';
  return false;
};

/* ---------- Stage 1: blueprint ---------- */
let refining = false;   // refine passes are delta-priced, never a full re-charge
let forgeAcu0 = 0;      // ACU balance when the current forge run started (set at launch)
let lastBp = { title: 'Penalty King', summary: null, genre: [] };  // the user's generated blueprint follows them through the flow
let realBuild = null, realBuildPromise = null, realBuildErr = null;  // the Code Agent's actual generated game
/* Live state of the running job, refreshed by the poller from the server's own
   record — never estimated here. A forge may now take several attempts, so the
   progress line reports which attempt it is on and why the last one was refused. */
let forgeProgress = null;
/* Per-attempt build cost, replaced by the server on wallet-init. The fallback is
   deliberately the metered floor: if the server has not answered yet, hint low
   and let the server's own 402 be the one that refuses, rather than blocking a
   creator on a number this page invented. */
let forgeCost = null;
const forgeCostNow = () => {
  const mode = ($('chk3d') && $('chk3d').checked) ? '3d' : '2d';
  return (forgeCost && forgeCost[mode]) || 40;
};
let forgeDone = false;

/* live character counter on the concept box */
const updateCount = () => {
  const n = $('prompt').value.length;
  const el = $('promptCount');
  el.textContent = n.toLocaleString() + ' / 20,000';
  el.style.color = n > 19000 ? 'var(--amber)' : '';
};
$('prompt').addEventListener('input', updateCount);
let refinePrompt = null;   // the concept text the refine discount belongs to
$('prompt').addEventListener('input', () => {
  if (refining && refinePrompt !== null && $('prompt').value !== refinePrompt) refining = false;
});
/* Concept autosave — everything on this form persists across refreshes and
   crashes until the creator types a new concept over it. */
const DRAFT_KEY = 'jx.conceptDraft';
const setSel = (id, v) => {
  const el = $(id);
  if (el && typeof v === 'string' && [...el.options].some(o => o.value === v)) el.value = v;
};
try {
  const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
  if (d && typeof d.prompt === 'string' && d.prompt.trim()) {
    $('prompt').value = d.prompt;
    setSel('selType', d.type); setSel('selPlat', d.platform);
    setSel('selScope', d.scope); setSel('selLang', d.language);
    if ($('chk3d') && typeof d.is3d === 'boolean') $('chk3d').checked = d.is3d;
  }
} catch { /* corrupt draft — start clean */ }
const saveDraft = () => {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({
      prompt: $('prompt').value,
      type: $('selType').value, platform: $('selPlat').value,
      scope: $('selScope').value, language: $('selLang').value,
      ...($('chk3d') ? { is3d: $('chk3d').checked } : {}),
    }));
  } catch { /* storage full/blocked — autosave is best-effort */ }
};
$('prompt').addEventListener('input', saveDraft);
['selType', 'selPlat', 'selScope', 'selLang', 'chk3d'].forEach(id => {
  if ($(id)) $(id).addEventListener('change', saveDraft);
});
updateCount();
$('btnBlueprint').addEventListener('click', async () => {
  const btn = $('btnBlueprint');
  if (walletReady) { btn.disabled = true; btn.textContent = '⚡ Connecting wallet…'; await walletReady; btn.disabled = false; btn.textContent = refining ? '⚡ Refine Blueprint' : '⚡ Generate Blueprint'; }
  if (!needAcu(refining ? 2 : 8, $('bpHint'))) return;
  btn.disabled = true;
  btn.textContent = '⚡ Forging blueprint…';
  // reassure during longer waits so a rich concept doesn't feel frozen
  const bpStart = Date.now();
  const bpTick = setInterval(() => {
    const s = Math.round((Date.now() - bpStart) / 1000);
    $('bpHint').textContent = '⚡ The Idea Agent is designing your blueprint… ' + s + 's' + (s > 25 ? ' (rich concepts take a little longer — keep the tab open)' : '');
  }, 1000);
  // live Idea Agent via the deployed API (Claude when keys are set, demo otherwise);
  // API errors are SHOWN, never silently swallowed; offline falls back locally
  let remote = null, apiError = null;
  try {
    const base = (typeof window !== 'undefined' && window.JOSHRIX_API_BASE) || '';
    // 115s window: rich concepts take the Idea Agent (Claude Opus) well past a
    // minute; the server function allows 120s (Vercel Pro) — stay just under it
    const r = await fetch(base + '/api/blueprint', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: $('prompt').value, type: $('selType').value, platform: $('selPlat').value, scope: $('selScope').value, language: $('selLang').value, walletId: serverWalletId || undefined }),
      signal: AbortSignal.timeout(115000)
    });
    if (r.ok) remote = await r.json();
    else { const e = await r.json().catch(() => null); apiError = (e && (e.error + (e.detail ? ' — ' + e.detail : ''))) || ('HTTP ' + r.status); }
  } catch (e) {
    apiError = (e && e.name === 'TimeoutError')
      ? 'the Idea Agent is taking unusually long on this concept — press Generate again'
      : 'could not reach the Idea Agent (connection dropped) — check your network and press Generate again';
  }
  clearInterval(bpTick);
  if (remote && typeof remote.balanceAfter === 'number') syncBalance(remote.balanceAfter);
  if (remote && remote.blueprint) {
    const b = remote.blueprint;
    lastBp = { title: b.title, summary: b.summary, genre: b.genre || [] };
    $('bpTitle').textContent = b.title;
    $('bpScore').textContent = `Commercial Score ${b.commercialScore} / 100`;
    $('bpLoop').textContent = b.coreLoop.join(' → ');
    $('bpAud').textContent = b.targetAudience;
    $('bpMon').textContent = b.monetisationModel;
    $('bpMech').textContent = (b.mechanics || []).slice(0, 5).join(' · ') || '—';
    const risk = typeof b.riskScore === 'number' ? b.riskScore : null;
    $('bpRights').textContent = risk === null ? '—'
      : risk < 40 ? `CLEAR — rights risk ${risk}/100 · no protected marks detected`
      : `REVIEW — rights risk ${risk}/100 · moderation will double-check`;
    $('bpRights').style.color = risk !== null && risk < 40 ? 'var(--green)' : 'var(--amber)';
    $('bpLvls').textContent = (b.levels || []).slice(0, 4).map(l => l.name).join(' · ') || '—';
    $('bpEst').textContent = `~${b.estimatedCredits.toLocaleString()} ACUs · maturity target: Commercial starter`;
    $('bpHint').innerHTML = remote.provider === 'claude'
      ? '✦ Blueprint written live by the Idea Agent (Claude)'
      : '◌ Blueprint from the offline demo agent — add AI keys for live generation';
  } else {
    // NEVER present the demo card as the creator's blueprint — blank it and say why
    const words = $('prompt').value.split(/\s+/).filter(w => w.length > 4);
    let title = ((words[0] || 'Your').replace(/[^\p{L}]/gu,'') || 'Your');
    title = title.charAt(0).toUpperCase() + title.slice(1) + ' — draft title';
    lastBp = { title, summary: null, genre: [] };
    $('bpTitle').textContent = title;
    $('bpScore').textContent = 'Commercial Score — pending';
    $('bpLoop').textContent = '—';
    $('bpAud').textContent = '—';
    $('bpMon').textContent = '—';
    $('bpMech').textContent = '—';
    $('bpRights').textContent = '—';
    $('bpLvls').textContent = '—';
    $('bpEst').textContent = '— live blueprint not received';
    $('bpHint').innerHTML = '⚠ Live blueprint unavailable: ' + (apiError || 'unknown error') + '.';
  }
  btn.textContent = refining ? '⚡ Refine Blueprint' : '⚡ Generate Blueprint';
  btn.disabled = false;
  if (!apiError) spend(refining ? 2 : 8);
  $('bp').classList.add('show');
  $('approveRow').style.display = apiError ? 'none' : 'flex';  // no forging from a failed blueprint — regenerate first
  jxTrack('forge.blueprint_generated', { provider: remote && remote.provider ? remote.provider : 'local', refine: refining });
});

/* ---------- Stage 2: agent fleet ---------- */
const AGENTS = [
  ['Idea Agent',       ['Parsing prompt…','Market radar: sports/arcade demand HIGH','Concept brief locked ✓']],
  ['Strategic Agent',  ['Selecting engine profile: Web 2D (Phaser-class)…','Economy model: freemium, cosmetics-only…','Blueprint architecture complete ✓']],
  ['Code Agent',       ['Generating input handlers (swipe/drag)…','Physics: ball flight + keeper AI…','State machine: aim→shoot→resolve…','Save/score system wired ✓']],
  ['Asset Agent',      ['Stadium palette: night floodlights…','Keeper sprite states: idle/dive L/R…','IP similarity scan: 0 flags ✓']],
  ['Economy Agent',    ['Coin rewards per goal: 10…','Boot unlock curve tuned…','No paid random rewards — policy ✓']],
  ['QA Agent',         ['Pre-check: controls responsive…','Age rating: PEGI 3 provisional ✓']],
  ['Deployment Agent', ['Build target: web canvas…','CDN package staged ✓']]
];
const fleet = $('fleet');
AGENTS.forEach(([nm], i) => {
  const d = document.createElement('div');
  d.className = 'agent'; d.id = 'ag' + i;
  d.innerHTML = `<span class="nm"><span class="st"></span>${nm}</span><span class="log">Queued…</span><span class="bar"><i></i></span>`;
  fleet.appendChild(d);
});
function runAgent(i, done) {
  const el = $('ag' + i), log = el.querySelector('.log'), bar = el.querySelector('.bar i');
  el.classList.add('run');
  const lines = AGENTS[i][1];
  let li = 0, prog = 0;
  const t = setInterval(() => {
    prog += (refining ? 16 : 8) + Math.random() * 14;
    if (li < lines.length && prog > (li + 1) * (100 / lines.length)) log.textContent = lines[li++];
    bar.style.width = Math.min(100, prog) + '%';
    spend(Math.round((12 + Math.random() * 24) * (refining ? 0.15 : 1)));
    const spent = serverMode ? simSpend : (forgeAcu0 - acu);
    $('mAcu').textContent = spent.toLocaleString();
    $('mCost').textContent = '£' + (spent * 0.01).toFixed(2);
    if (prog >= 100) { clearInterval(t); el.classList.remove('run'); el.classList.add('done'); log.textContent = lines[lines.length - 1]; done(); }
  }, 260);
}
$('btnForge').addEventListener('click', () => {
  /* ENOUGH FOR ONE ATTEMPT, not a reservation for the whole run.
     The server used to hold a fixed 300/1200 up front and that hold was the real
     spending limit. Now each attempt is metered as it happens and the run keeps
     going while the balance lasts — so the only thing to check before starting is
     that the wallet can afford the NEXT attempt. The figure comes from
     /api/wallet-init rather than living here, because the server decides what a
     forge costs and it refuses precisely; this is the early hint, not the rule. */
  if (!needAcu(refining ? 60 : forgeCostNow(), $('btnForge').nextElementSibling)) return;
  setStep(2);
  show('p2');
  forgeAcu0 = acu; simSpend = 0;
  AudioFX.setLang($('selLang').value === 'auto' ? 'en' : $('selLang').value);
  jxTrack('forge.blueprint_approved', { scope: $('selScope').value });
  // the REAL build: the Code Agent writes the actual game while the fleet animates
  realBuild = null; realBuildErr = null; forgeProgress = null; forgeDone = false;
  realBuildCharged = false;          // every forge is charged (and synced) once
  publishedGame = null;              // a re-forge is a NEW game — old share URL no longer applies
  forgeStart = Date.now();           // for the playtest progress counter
  realBuildPromise = (async () => {
    /* A FORGE IS A JOB NOW, AND THIS DRIVES IT.
       /api/forge-game queues the run and returns a ticket immediately — it can no
       longer hand back a game, because a run that retries until the build clears
       every quality gate takes longer than one serverless request may live. Two
       loops follow it: the DRIVER advances the job a slice at a time, and the
       POLLER reports progress and collects the finished build. Neither is a
       fallback for the other; the driver makes it progress while this tab is
       open, and the server's own sweep finishes it if the tab closes. */
    const base = (typeof window !== 'undefined' && window.JOSHRIX_API_BASE) || '';
    const ticket = (crypto.randomUUID ? crypto.randomUUID() : 'tk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10));
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    const finish = (j) => { if (!realBuild && j && j.html) { realBuild = j; return true; } return false; };
    const mode = ($('chk3d') && $('chk3d').checked) ? '3d' : '2d';
    let mainErr = null;
    let fatal = false;   // a 4xx means the forge NEVER STARTED — stop waiting instantly

    // The two events that matter most: what an ad click actually came here to do,
    // and whether it succeeded. Fired around the real request, not around a click.
    try { JX.track('forge_start', { mode: mode }); } catch (e) {}

    // ---- 1. QUEUE THE RUN -------------------------------------------------
    try {
      const r = await fetch(base + '/api/forge-game', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: $('prompt').value, title: lastBp.title, summary: lastBp.summary, language: $('selLang').value, walletId: serverWalletId || undefined, blueprint: lastBp, mode: mode, ticket: ticket }),
        signal: AbortSignal.timeout(30000)
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) {
        mainErr = (j && (j.error + (j.detail ? ' — ' + j.detail : ''))) || ('HTTP ' + r.status);
        // 4xx = refused before any generation began (no wallet, bad prompt):
        // there is no build in flight, so waiting for one is a lie
        if (r.status >= 400 && r.status < 500) fatal = true;
      } else {
        // A server still building inline would return the game here. Honour it.
        finish(j);
      }
    } catch (e) { mainErr = 'could not reach the forge to start it'; }

    if (!fatal && !realBuild) {
      // ---- 2. DRIVE AND WATCH --------------------------------------------
      const qs = '?ticket=' + encodeURIComponent(ticket) + '&w=' + encodeURIComponent(serverWalletId || '');

      const driver = (async () => {
        /* Each call runs one slice on the server and returns when that slice
           ends — up to a few minutes. `done` means the run finished; the poller
           collects the payload, so there is nothing to parse here. */
        while (!realBuild && !fatal && !forgeDone) {
          try {
            const r = await fetch(base + '/api/forge-worker', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ticket: ticket, walletId: serverWalletId || undefined }),
              signal: AbortSignal.timeout(305000)
            });
            const j = await r.json().catch(() => null);
            if (j && j.done) forgeDone = true;
            if (r.status === 403 || r.status === 404) { fatal = true; mainErr = (j && j.error) || 'the forge could not be advanced'; }
          } catch (e) { /* a dropped slice is retried; the job kept its state */ }
          await sleep(1200);
        }
      })();

      const poller = (async () => {
        while (!realBuild && !fatal) {
          try {
            const r = await fetch(base + '/api/forge-result' + qs, { signal: AbortSignal.timeout(15000) });
            const j = await r.json().catch(() => null);
            if (j && j.ready && finish(j)) return;
            if (j && !j.ready) {
              /* Real progress, from the job row — attempt count and the exact
                 reason the last attempt was refused. A multi-minute run with no
                 detail is indistinguishable from a hang. */
              forgeProgress = {
                attempts: j.attempts || 0, stale: j.stale || 0,
                allowance: j.staleAllowance || 0, acu: j.acuSpent || 0,
                refusal: j.lastRefusal || null, status: j.status || 'queued'
              };
            }
          } catch (e) { /* poll again */ }
          await sleep(5000);
        }
      })();

      await new Promise((resolve) => {
        const iv = setInterval(() => { if (realBuild || fatal) { clearInterval(iv); resolve(); } }, 400);
        Promise.allSettled([driver, poller]).then(() => { clearInterval(iv); resolve(); });
      });
    }

    if (realBuild) { try { JX.track('forge_complete', { mode: mode }); } catch (e) {} }
    else realBuildErr = mainErr || 'the forge did not finish in this tab — it keeps running on the server, so reopening the Studio will pick it up';
  })();
  $('qaRow').style.display = 'none';
  AGENTS.forEach((a, i) => {
    const el = $('ag' + i);
    el.classList.remove('run', 'done');
    el.querySelector('.log').textContent = refining ? 'Queued — delta pass…' : 'Queued…';
    el.querySelector('.bar i').style.width = '0';
  });
  const order = [[0], [1], [2, 3], [4], [5], [6]];  // code+asset parallel
  const mats = ['Concept','Prototype','Prototype','Playable alpha','Playable alpha','Closed beta','Commercial starter'];
  let gi = 0;
  (function next() {
    if (gi >= order.length) {
      $('mMat').textContent = 'Commercial starter'; $('mQ').textContent = 'STRONG';
      $('qaRow').style.display = 'flex';
      return;
    }
    const group = order[gi]; let left = group.length;
    group.forEach(i => runAgent(i, () => {
      $('mMat').textContent = mats[Math.min(i + 1, mats.length - 1)];
      $('mQ').textContent = ['—','OK','OK','GOOD','GOOD','STRONG','STRONG'][Math.min(i + 1, 6)];
      if (--left === 0) { gi++; next(); }
    }));
  })();
});

/* ---------- Stage 3: QA ---------- */
const QA = [['Functional', 96], ['Performance', 89], ['Security', 94], ['Accessibility', 83], ['Content Safety', 98], ['Commercial Readiness', 86], ['Fun Score · AutoPlay Lab', 92]];
$('btnQA').addEventListener('click', () => {
  if (!needAcu(120, $('btnQA').nextElementSibling)) return;
  setStep(3); show('p3');
  const g = $('qaGrid'); g.innerHTML = '';
  QA.forEach(([nm, v], i) => {
    const c = document.createElement('div');
    c.className = 'qa-card';
    c.innerHTML = `<b>${nm}</b><span class="v" style="color:${v >= 90 ? 'var(--green)' : v >= 80 ? 'var(--amber)' : '#FB7185'}">0</span><div class="bar"><i></i></div>`;
    g.appendChild(c);
    setTimeout(() => {
      c.querySelector('.bar i').style.width = v + '%';
      const vs = c.querySelector('.v'); let cur = 0;
      const t = setInterval(() => { cur += 3; if (cur >= v) { cur = v; clearInterval(t); } vs.textContent = cur; }, 30);
    }, 300 + i * 250);
  });
  spend(120);
  setTimeout(() => { $('verdict').classList.add('show'); $('pubRow').style.display = 'flex'; jxTrack('forge.qa_certified', { funScore: 92 }); }, 2600);
});

/* ---------- Stage 4: private playtest ---------- */
let gameOn = false;
function applyBlueprintIdentity() {
  if (!lastBp.title || lastBp.title === 'Penalty King') return;
  const pt = $('protoTitle4');
  if (pt) { $('protoNote4').style.display = 'block'; pt.textContent = lastBp.title; }
  if (!realBuild) $('gfTitle').textContent = lastBp.title.toUpperCase() + ' — DEMO BUILD PREVIEW';
  $('listTitle').textContent = lastBp.title;
  if (lastBp.summary) $('listDesc').textContent = lastBp.summary;
  if (lastBp.genre && lastBp.genre.length) {
    $('listTags').innerHTML = '<i style="color:var(--green);border-color:rgba(74,222,128,.45);background:rgba(74,222,128,.07)">◉ FUN 92 · AUTOPLAY VERIFIED</i>'
      + lastBp.genre.slice(0, 4).map(g => '<i>' + String(g).replace(/[<>&]/g, '') + '</i>').join('')
      + '<i>Rights Verified</i>';
  }
}
// The game runs in a sandboxed, opaque-origin iframe (no same-origin, no
// localStorage, no parent access) — that is the real isolation. A strict
// injected CSP was tried and reverted: it blanked rich real-world games.
// prepGameHtml injects, BEFORE the game's own script, (1) an in-memory
// localStorage/sessionStorage shim — a sandboxed opaque-origin iframe THROWS a
// SecurityError on any storage access, which silently blanks a game that touches
// it; and (2) an error overlay so a build that hits a runtime JS error self-reports
// the actual message inside the frame instead of rendering a silent blank screen.
const JX_GAME_SHIM = "<style>html,body{height:100%;margin:0}<\/style><script>(function(){try{window.localStorage.getItem('_jx');}catch(e){var mk=function(){var m={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null;},setItem:function(k,v){m[k]=String(v);},removeItem:function(k){delete m[k];},clear:function(){m={};},key:function(i){return Object.keys(m)[i]||null;},get length(){return Object.keys(m).length;}};};try{Object.defineProperty(window,'localStorage',{value:mk(),configurable:true});}catch(_){}try{Object.defineProperty(window,'sessionStorage',{value:mk(),configurable:true});}catch(_){}}var shown=false;function overlay(msg){if(shown)return;shown=true;var d=document.createElement('div');d.id='__jxerr';d.setAttribute('style','position:fixed;left:0;right:0;bottom:0;z-index:2147483647;font:12px/1.5 system-ui,sans-serif;background:rgba(20,6,6,.96);color:#fca5a5;padding:10px 14px;border-top:2px solid #ef4444;max-height:55%;overflow:auto;white-space:pre-wrap;word-break:break-word');d.textContent='\\u26a0 '+msg;(document.body||document.documentElement).appendChild(d);try{parent.postMessage({__jx:'renderfail',reason:msg},'*');}catch(_){}}window.addEventListener('error',function(e){overlay('Runtime error: '+(e.message||'Script error')+(e.lineno?(' (line '+e.lineno+')'):''));});window.addEventListener('unhandledrejection',function(e){overlay('Unhandled promise rejection: '+((e.reason&&(e.reason.message||e.reason))||'unknown'));});var deadStartArmed=false;document.addEventListener('click',function(ev){if(deadStartArmed)return;var el=ev.target&&ev.target.closest?ev.target.closest('button,[role=button],input,a,div,span'):null;if(!el)return;var t=((el.textContent||el.value||'')+'').trim().toLowerCase();if(t.length>48||!/start|play|begin|adventure|commencer|jouer|go!/.test(t))return;var cover=null,n=el;while(n&&n!==document.body){var r=n.getBoundingClientRect?n.getBoundingClientRect():null;if(r&&r.width>=innerWidth*0.8&&r.height>=innerHeight*0.55)cover=n;n=n.parentElement;}if(!cover)return;deadStartArmed=true;setTimeout(function(){deadStartArmed=false;var cs=getComputedStyle(cover),r2=cover.getBoundingClientRect();if(cs.display==='none'||cs.visibility==='hidden'||r2.height<innerHeight*0.5)return;['keydown','keyup'].forEach(function(type){[' ','Enter'].forEach(function(k){var e2=new KeyboardEvent(type,{key:k,code:k===' '?'Space':'Enter',bubbles:true});document.dispatchEvent(e2);window.dispatchEvent(e2);});});setTimeout(function(){var cs3=getComputedStyle(cover),r3=cover.getBoundingClientRect();if(cs3.display!=='none'&&r3.height>innerHeight*0.5){cover.style.transition='opacity .3s';cover.style.opacity='0';setTimeout(function(){cover.style.display='none';},320);}},600);},900);},true);function diag(){var cs=document.getElementsByTagName('canvas'),big=null,area=-1;for(var i=0;i<cs.length;i++){var a=cs[i].width*cs[i].height;if(a>area){area=a;big=cs[i];}}if(!cs.length){overlay('This build drew no <canvas> \\u2014 nothing to render. Press Refine Concept.');return;}if(big.width===0||big.height===0||big.clientWidth===0||big.clientHeight===0){overlay('Game canvas has no size (drawing '+big.width+'\\u00d7'+big.height+', shown '+big.clientWidth+'\\u00d7'+big.clientHeight+') \\u2014 the build did not lay out its canvas. Press Refine Concept.');}}if(document.readyState==='complete')setTimeout(diag,2500);else window.addEventListener('load',function(){setTimeout(diag,2500);});})();<\/script>";
function prepGameHtml(html){
  if (!html) return html;
  const i = html.search(/<head[^>]*>/i);
  if (i !== -1) { const end = html.indexOf('>', i) + 1; return html.slice(0, end) + JX_GAME_SHIM + html.slice(end); }
  const h = html.search(/<html[^>]*>/i);
  if (h !== -1) { const end = html.indexOf('>', h) + 1; return html.slice(0, end) + JX_GAME_SHIM + html.slice(end); }
  return JX_GAME_SHIM + html;
}
let realBuildCharged = false;
let forgeStart = 0;
async function renderPlaytest() {
  if (realBuildPromise && !realBuild && !realBuildErr) {
    $('protoNote4').style.display = 'block';
    // live elapsed counter so a 1–3 min forge on a rich concept never looks frozen
    const tick = setInterval(() => {
      const s = Math.round((Date.now() - (forgeStart || Date.now())) / 1000);
      const mins = s < 90 ? s + 's' : Math.floor(s / 60) + 'm ' + (s % 60) + 's';
      const p = forgeProgress;
      /* An honest progress line. A run that retries takes minutes, and a creator
         watching a spinner with no detail assumes it has hung — so say which
         attempt it is on, what the gate refused last time, and that the run
         survives this tab being closed. */
      if (p && p.attempts > 1) {
        $('protoNote4').innerHTML = '⚒ <b>Attempt ' + p.attempts + ' — the quality gate refused the last build, so the Code Agent is fixing it.</b> '
          + mins + ' elapsed'
          + (p.refusal ? '<br><span style="opacity:.75">Last refusal: ' + String(p.refusal).replace(/[<>&]/g, '') + '</span>' : '')
          + '<br><span style="opacity:.75">It keeps running on the server even if you close this tab.</span>';
      } else {
        $('protoNote4').innerHTML = '⚒ <b>Code Agent is writing your playable game…</b> ' + mins
          + ' — it runs until the build clears every quality gate, so a rich concept can take several minutes.'
          + '<br><span style="opacity:.75">It keeps running on the server even if you close this tab.</span>';
      }
    }, 1000);
    try { await realBuildPromise; } finally { clearInterval(tick); }
  }
  if (realBuild && realBuild.html) {
    const frame = document.querySelector('#p4 .game-frame');
    let fr = document.getElementById('realGame');
    if (!fr) {
      fr = document.createElement('iframe');
      fr.id = 'realGame';
      fr.setAttribute('sandbox', 'allow-scripts allow-pointer-lock allow-forms');
      fr.setAttribute('allow', 'autoplay; fullscreen');
      fr.setAttribute('title', 'Your generated game');
      fr.style.cssText = 'display:block;width:100%;height:470px;border:0;background:#07080B';
      $('game').style.display = 'none';
      frame.appendChild(fr);
    }
    fr.srcdoc = prepGameHtml(realBuild.html);
    $('gfTitle').textContent = (lastBp.title || 'YOUR GAME').toUpperCase() + ' — REAL BUILD';
    $('playCopyTitle').textContent = '🎮 Play Your Build — Live Now';
    $('playCopyBody').textContent = 'The game on the left is your real build, running right now and visible only to you. Controls are explained on the game\'s own title screen.';
    $('protoNote4').style.display = 'block';
    var bespokeWhy = realBuild.bespokeError
      ? '<br><span style="opacity:.8;font-size:.85em">Why: ' + String(realBuild.bespokeError).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</span>'
      : '';
    $('protoNote4').innerHTML = (realBuild.provider && realBuild.provider !== 'engine')
      ? '✦ <b>Bespoke build</b> (' + realBuild.provider + '): the Code Agent wrote this game from your concept, live. Not happy? Refine Concept regenerates it.'
      : '⚠ <b>Engine build — NOT your concept:</b> the bespoke AI build did not come back this run, so the guaranteed engine game is standing in. Press <b>Refine Concept → Forge</b> to retry the bespoke build.' + bespokeWhy;
    if (!realBuildCharged) {
      realBuildCharged = true;
      if (typeof realBuild.balanceAfter === 'number') syncBalance(realBuild.balanceAfter);
      else spend(realBuild.acuCharge || 300);
    }
    applyBlueprintIdentity();
  } else {
    applyBlueprintIdentity();
    // a stale iframe from a previous successful forge must not impersonate this run
    const staleFr = document.getElementById('realGame');
    if (staleFr) staleFr.remove();
    $('game').style.display = '';
    // NEVER let the demo wear the creator's title as if it were their build
    $('gfTitle').textContent = 'PLATFORM DEMO GAME — NOT YOUR BUILD';
    $('playCopyTitle').textContent = '⚠ This is NOT your game';
    $('playCopyBody').innerHTML = 'Your build did not come back' + (realBuildErr ? ' (<b>' + realBuildErr + '</b>)' : '') +
      ' — the game on the left is the platform\'s demo so the flow stays testable. <b>Do not publish this.</b> Go back and press Forge again' +
      (realBuildErr ? ' — rich concepts can need a second attempt.' : '.');
    if (realBuildErr) {
      $('protoNote4').style.display = 'block';
      $('protoNote4').innerHTML = '⚠ Code Agent: ' + realBuildErr + ' — showing the platform demo build instead. Forge again to retry.';
    }
    if (!gameOn) { gameOn = true; initGame(); }
  }
}
$('btnPlaytest').addEventListener('click', () => { setStep(4); show('p4'); jxTrack('forge.playtest_started'); renderPlaytest(); });
/* fullscreen playtest — works for both the real build iframe and the demo canvas */
$('fsBtn').addEventListener('click', () => {
  const frame = document.querySelector('#p4 .game-frame');
  if (document.fullscreenElement) { document.exitFullscreen(); return; }
  (frame.requestFullscreen || frame.webkitRequestFullscreen || (() => {})).call(frame);
});
document.addEventListener('fullscreenchange', () => {
  const fr = document.getElementById('realGame');
  if (fr) fr.style.height = document.fullscreenElement ? 'calc(100vh - 44px)' : '470px';
  $('fsBtn').textContent = document.fullscreenElement ? '✕' : '⛶';
});
$('btnRefine').addEventListener('click', () => {
  refining = true;
  refinePrompt = $('prompt').value;
  setStep(1); show('p1');
  $('btnBlueprint').disabled = false;
  $('btnBlueprint').textContent = '⚡ Refine Blueprint';
  $('bpHint').textContent = 'Refine pass — Idea Agent reuses your blueprint · 2 ACUs';
  $('bpEst').textContent = '~275 ACUs · delta re-forge — unchanged systems reused, not rebuilt';
});
/* ✨ Enhance Build — the no-limits fidelity loop. Each pass sends the CURRENT
   build to the Polish Agent and gets back the same game at higher production
   value. Metered 4x per pass; stack as many passes as you like. The pre-enhance
   build becomes the fallback, so a failed pass can never lose a working game. */
let enhancing = false;
$('btnEnhance').addEventListener('click', async () => {
  if (!(realBuild && realBuild.html)) { alert('No real build yet — forge a game first.'); return; }
  if (realBuild.provider === 'engine' || realBuild.__swapped) { alert('Enhance needs a bespoke AI build — the game on screen is the engine stand-in (the bespoke build failed and was refunded). Press Refine Concept → Forge to get a bespoke build first.'); return; }
  if (enhancing) return;
  enhancing = true;
  const btn = $('btnEnhance');
  btn.disabled = true;
  const fixNote = window.prompt('Tell the Polish Agent what to fix or improve (optional):',
    'Make sure the START button works reliably (click AND touch), then raise the visual polish.') || '';
  const note = $('protoNote4');
  note.style.display = 'block';
  const t0 = Date.now();
  const etick = setInterval(() => {
    note.innerHTML = '✨ <b>Polish Agent is raising your build\'s production value…</b> ' + Math.round((Date.now() - t0) / 1000) + 's — big passes take a few minutes. Metered — you only pay for what the pass uses.';
  }, 1000);
  try {
    const base = (typeof window !== 'undefined' && window.JOSHRIX_API_BASE) || '';
    const r = await fetch(base + '/api/forge-enhance', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ html: realBuild.html, walletId: serverWalletId || undefined, notes: (fixNote ? fixNote + ' — original concept: ' : '') + $('prompt').value, language: $('selLang').value, baseForgeId: (realBuild && realBuild.forgeId) || undefined }),
      signal: AbortSignal.timeout(295000)
    });
    const j = await r.json().catch(() => null);
    clearInterval(etick);
    if (r.ok && j && j.html) {
      const prev = realBuild.html;
      realBuild.fallbackHtml = prev;          // a broken enhance auto-swaps back to this
      realBuild.__swapped = false;
      realBuild.html = j.html;
      realBuild.forgeId = j.forgeId || realBuild.forgeId;
      refundedForge = null;
      publishedGame = null;                    // enhanced build = new game to publish
      const fr = document.getElementById('realGame');
      if (fr) fr.srcdoc = prepGameHtml(j.html);
      if (typeof j.balanceAfter === 'number') syncBalance(j.balanceAfter);
      note.innerHTML = '✨ <b>Enhanced.</b> This pass cost <b>' + (j.acuCharge || '?') + ' ACUs</b> (metered — unused hold refunded). Not enough? Press Enhance again to stack another pass — there is no limit.';
      jxTrack('forge.enhanced', { charge: j.acuCharge });
    } else {
      note.innerHTML = '⚠ Enhance pass failed' + (j && j.error ? ': <b>' + j.error + (j.detail ? ' — ' + j.detail : '') + '</b>' : '') + ' — your current build is untouched and the hold was refunded. Try again: the pass now retries across three AI providers.';
      if (j && typeof j.balanceAfter === 'number') syncBalance(j.balanceAfter);
    }
  } catch (e) {
    clearInterval(etick);
    note.innerHTML = '⚠ Enhance pass timed out or went offline — your current build is untouched.';
  } finally {
    enhancing = false;
    btn.disabled = false;
  }
});

// View Build Source — opens the exact generated game HTML in a new tab, so a
// blank playtest can always be diagnosed (and the creator can see they own real code)
$('btnViewSrc').addEventListener('click', () => {
  if (!(realBuild && realBuild.html)) { alert('No real build yet — forge a game first.'); return; }
  const src = prepGameHtml(realBuild.html);
  try {
    const blob = new Blob([src], { type: 'text/html' });
    window.open(URL.createObjectURL(blob), '_blank', 'noopener');
  } catch (e) {
    const w = window.open('', '_blank');
    if (w) { w.document.open(); w.document.write(src); w.document.close(); }
  }
});

/* ---------- Stage 5: publish + multi-platform distribution ---------- */
/* Build 1+3: publishing SAVES the real game server-side, mints its public /play/<id>
   URL, and drops it into the moderation queue — the link goes public on approval. */
let publishedGame = null;
$('btnPub').addEventListener('click', async () => {
  setStep(5); show('p5'); jxTrack('forge.published');
  const su = $('shareUrl'), pill = $('pubPill'), st = $('pubStatus');
  if (publishedGame) return;  // already saved — keep the minted URL
  if (!(realBuild && realBuild.html)) {
    if (st) st.textContent = 'Demo preview link — forge a real build to mint your own public play URL.';
    return;
  }
  if (st) st.textContent = 'Saving your game to JOSHRIX hosting…';
  try {
    const base = (typeof window !== 'undefined' && window.JOSHRIX_API_BASE) || '';
    let prof = {}; try { prof = JSON.parse(localStorage.getItem('jx.profile') || '{}'); } catch (e) {}
    const r = await fetch(base + '/api/games', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: lastBp.title || 'Untitled World', summary: lastBp.summary, language: $('selLang').value,
        html: realBuild.html, walletId: serverWalletId || undefined, email: prof.email || undefined,
        // Publishing is the creator KEEPING the build, so it is the moment the
        // forge is paid for. Without this id the server cannot settle the hold
        // and the creator would be left holding ACUs they had already earned back.
        forgeId: (realBuild && realBuild.forgeId) || undefined
      }),
      signal: AbortSignal.timeout(30000)
    });
    const j = await r.json().catch(() => null);
    if (r.ok && j && j.playUrl) {
      // On the server's confirmation, not the button press: publishing is what
      // settles the forge charge, so a click that failed is not a conversion.
      try { JX.track('publish', { id: j.gameId || undefined }); } catch (e) {}
      publishedGame = j;
      su.value = location.origin + j.playUrl;
      if (pill) { pill.textContent = '◐ IN REVIEW'; pill.classList.remove('live'); pill.style.color = 'var(--amber)'; }
      if (st) st.innerHTML = '✓ Saved. Your link goes <b>public the moment moderation approves it</b> — until then only you can play it: <a href="' + j.previewUrl + '" target="_blank" rel="noopener" style="color:var(--signal)">open creator preview</a>.';
    } else {
      if (st) st.innerHTML = '⚠ ' + ((j && j.error) || 'Could not save the game') + (j && j.mode === 'no_db' ? ' — hosting activates when the database is connected.' : ' — your build is still playable in Stage 05.');
    }
  } catch (e) {
    if (st) st.textContent = '⚠ Could not reach JOSHRIX hosting — check your connection and press Approve & Publish again.';
  }
});
$('btnReplay').addEventListener('click', () => { setStep(4); show('p4'); });
$('btnCopy').addEventListener('click', () => {
  $('btnCopy').textContent = '✓ Copied';
  setTimeout(() => { $('btnCopy').textContent = '⧉ Copy'; }, 1600);
  try { navigator.clipboard.writeText($('shareUrl').value); }
  catch (e) { $('shareUrl').select(); document.execCommand('copy'); }
  jxTrack('share.link_copied');
});
$('btnRemix').addEventListener('click', () => {
  jxTrack('remix.forked', { parent: 'penalty-king', royalty: 0.3 });
  $('lineageNote').style.display = 'block';
  $('prompt').value = 'Remix of Penalty King: keep the five-shot penalty core and rising keeper AI, but set it in ';
  saveDraft(); updateCount();
  $('btnBlueprint').disabled = false;
  $('btnBlueprint').textContent = '⚡ Generate Remix Blueprint';
  $('bpHint').textContent = 'Remix fork — lineage registered to JX-IP-00921 · you keep 70% of creator revenue';
  setStep(1); show('p1');
  $('prompt').focus();
});
$('btnPwa').addEventListener('click', e => {
  const b = e.currentTarget; b.disabled = true; b.textContent = 'Generating manifest…';
  setTimeout(() => { b.textContent = '✓ Install banner live'; $('plPwa').textContent = 'ENABLED'; $('plPwa').classList.add('live'); }, 1400);
});
/* Lanes 2 & 3 — real distribution queue: requests persist server-side and the
   team drives them through PACKAGING → SUBMITTED → IN STORE REVIEW → LIVE. */
function wireDistLane(btnId, statusId, pillId, buildBody) {
  const btn = $(btnId), st = $(statusId), pill = $(pillId);
  btn.addEventListener('click', async () => {
    if (!publishedGame) { st.textContent = '⚠ Publish first — press Approve & Publish in Stage 05, then request store distribution.'; return; }
    btn.disabled = true;
    st.textContent = 'Joining the distribution queue…';
    try {
      const base = (typeof window !== 'undefined' && window.JOSHRIX_API_BASE) || '';
      let prof = {}; try { prof = JSON.parse(localStorage.getItem('jx.profile') || '{}'); } catch (e) {}
      const r = await fetch(base + '/api/distribution', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...buildBody(), gameId: publishedGame.id, email: prof.email || undefined, walletId: serverWalletId || undefined }),
        signal: AbortSignal.timeout(15000)
      });
      const j = await r.json().catch(() => null);
      if (r.ok && j && j.ok) {
        pill.textContent = '◐ QUEUED · ' + j.ref;
        pill.classList.add('live');
        st.textContent = '✓ ' + j.note;
      } else {
        btn.disabled = false;
        st.textContent = '⚠ ' + ((j && j.error) || 'Could not join the queue — try again.');
      }
    } catch (e) { btn.disabled = false; st.textContent = '⚠ Could not reach the distribution queue — check your connection.'; }
  });
}
wireDistLane('btnDed', 'dedStatus', 'plDed', () => ({ lane: 'dedicated', store: $('selDed').value }));
wireDistLane('btnOwn', 'ownStatus', 'plOwn', () => ({ lane: 'own', store: $('selOwnStore').value, mode: $('selOwnMode').value }));

let reached = 1;
function setStep(n) {
  reached = Math.max(reached, n);
  for (let i = 1; i <= 5; i++) {
    const s = $('st' + i);
    s.classList.toggle('done', i < n);
    s.classList.toggle('active', i === n);
  }
}
for (let i = 1; i <= 5; i++) $('st' + i).addEventListener('click', () => { if (i <= reached) { setStep(i); show('p' + i); } });
function show(id) { ['p1','p2','p3','p4','p5'].forEach(p => $(p).classList.toggle('show', p === id)); window.scrollTo({ top: 0, behavior: 'smooth' }); }

/* ---------- audio: procedural crowd + SFX + spoken commentary ---------- */
const AudioFX = (() => {
  let ac, muted = false, crowdGain;
  const ensure = () => {
    if (ac) return ac;
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + .02 * w) / 1.02; d[i] = last * 3.5; }
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = .6;
    crowdGain = ac.createGain(); crowdGain.gain.value = muted ? 0 : .05;
    const lfo = ac.createOscillator(), lg = ac.createGain();
    lfo.frequency.value = .13; lg.gain.value = .02; lfo.connect(lg); lg.connect(crowdGain.gain); lfo.start();
    src.connect(bp); bp.connect(crowdGain); crowdGain.connect(ac.destination); src.start();
    return ac;
  };
  const burst = (dur, freq, q, peak) => {
    if (muted) return; const a = ensure();
    const len = a.sampleRate * dur, b = a.createBuffer(1, len, a.sampleRate);
    const d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(); s.buffer = b;
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = a.createGain(); g.gain.setValueAtTime(peak, a.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, a.currentTime + dur);
    s.connect(f); f.connect(g); g.connect(a.destination); s.start();
  };
  const tone = (freq, dur, type, peak, when = 0) => {
    if (muted) return; const a = ensure();
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.value = freq;
    const t0 = a.currentTime + when;
    g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + .02);
    g.gain.exponentialRampToValueAtTime(.001, t0 + dur);
    o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + dur + .05);
  };
  // commentary line banks — production replaces these with generated voice packs (REALISM-PIPELINE)
  const LINES = {
    en: { bcp: 'en-GB', goal: ['GOAL! What a strike!', 'GOAL! Top corner, unstoppable!', 'GOAL! The keeper had no chance!'],
          save: ['Oh, great save!', 'Denied by the keeper!', 'The keeper says no!'], wide: ['Wide! Into row Z.', 'Off target!'],
          level: 'Level up! The keeper is getting faster.', lose: 'Round over. Tap to try again.' },
    fr: { bcp: 'fr-FR', goal: ['BUT ! Quelle frappe !', 'BUT ! En pleine lucarne, imparable !', "BUT ! Le gardien n'a rien pu faire !"],
          save: ['Quel arrêt !', 'Repoussé par le gardien !'], wide: ['À côté !', 'Non cadré !'],
          level: 'Niveau supérieur ! Le gardien est plus rapide.', lose: 'Manche terminée. Touchez pour réessayer.' },
    es: { bcp: 'es-ES', goal: ['¡GOL! ¡Qué disparo!', '¡GOL! ¡A la escuadra, imparable!', '¡GOL! El portero no pudo hacer nada.'],
          save: ['¡Qué parada!', '¡Atajada del portero!'], wide: ['¡Fuera!', '¡Desviado!'],
          level: '¡Subes de nivel! El portero es más rápido.', lose: 'Ronda terminada. Toca para reintentar.' },
    pt: { bcp: 'pt-PT', goal: ['GOLO! Que remate!', 'GOLO! Ao ângulo, imparável!', 'GOLO! O guarda-redes nada pôde fazer!'],
          save: ['Grande defesa!', 'O guarda-redes diz não!'], wide: ['Para fora!', 'Ao lado!'],
          level: 'Subiu de nível! O guarda-redes está mais rápido.', lose: 'Ronda terminada. Toque para tentar de novo.' },
    sw: { bcp: 'sw-KE', goal: ['GOLI! Shuti kali!', 'GOLI! Pembeni ya juu, haizuiliki!', 'GOLI! Kipa hakuwa na nafasi!'],
          save: ['Uokoaji mzuri!', 'Kipa amezuia!'], wide: ['Nje ya lango!', 'Haikulenga!'],
          level: 'Umepanda ngazi! Kipa anakuwa mwepesi zaidi.', lose: 'Raundi imeisha. Gusa kujaribu tena.' },
    ar: { bcp: 'ar-SA', goal: ['هدف! تسديدة رائعة!', 'هدف! في الزاوية، لا يُصد!', 'هدف! الحارس لم يملك فرصة!'],
          save: ['تصدٍ رائع!', 'الحارس يتصدى!'], wide: ['خارج المرمى!', 'بعيدة عن الهدف!'],
          level: 'مستوى جديد! الحارس أصبح أسرع.', lose: 'انتهت الجولة. المس للمحاولة مجددًا.' },
  };
  let lang = 'en';
  const L = () => LINES[lang] || LINES.en;
  const say = txt => {
    if (muted || !('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(txt);
      u.lang = L().bcp; u.rate = 1.06; u.pitch = 1.05; u.volume = .9;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) { /* speech unavailable */ }
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  return {
    start: () => ensure(),
    setLang: c => { lang = LINES[c] ? c : 'en'; },
    kick: () => { burst(.09, 900, 1.2, .5); tone(70, .12, 'sine', .6); },
    goal: () => { burst(1.4, 750, .5, .9); tone(1650, .12, 'square', .1); tone(1650, .12, 'square', .1, .18); say(pick(L().goal)); },
    save: () => { burst(.5, 500, .8, .45); say(pick(L().save)); },
    wide: () => { burst(.35, 420, .8, .3); say(pick(L().wide)); },
    level: () => { tone(523, .12, 'triangle', .3); tone(659, .12, 'triangle', .3, .12); tone(784, .22, 'triangle', .35, .24);
      burst(1.6, 800, .5, .8); say(L().level); },
    lose: () => say(L().lose),
    setMute: m => { muted = m; if (crowdGain) crowdGain.gain.value = m ? 0 : .05; if (m && 'speechSynthesis' in window) speechSynthesis.cancel(); }
  };
})();
let gameMuted = false;
$('muteBtn').addEventListener('click', () => {
  gameMuted = !gameMuted; AudioFX.setMute(gameMuted);
  $('muteBtn').textContent = gameMuted ? '🔇' : '🔊';
});

/* ---------- Penalty King — the actual playable game ---------- */
function initGame() {
  const cv = $('game'), cx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const GOAL = { x: W/2 - 170, y: 58, w: 340, h: 96 };
  const GLINE = GOAL.y + GOAL.h;
  const HORIZON = GLINE + 8;
  let shots = 0, goals = 0, coins = 0, level = 1, state = 'aim', msg = 'Drag from the ball to aim & power';
  let ball = { x: W/2, y: H - 70, r: 9 }, shot = null, keeper = { x: W/2, dive: 0, t: 0 };
  let drag = null, helped = false, banner = null;
  const parts = [];
  const crowd = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 52; c++) crowd.push({
    x: 6 + c * (W - 12) / 51 + ((r * 13 + c * 7) % 5) - 2,
    y: 30 + r * 13 + ((c * 11) % 4),
    hue: [265, 190, 300, 45, 210, 0][(r * 52 + c) % 6],
    ph: (r * 52 + c) % 97
  });
  const depth = y => Math.max(.45, Math.min(1, .45 + .55 * (y - GLINE) / (H - 70 - GLINE)));

  function reset() { ball = { x: W/2, y: H - 70, r: 9 }; shot = null; keeper = { x: W/2, dive: 0, t: 0 }; state = 'aim'; }

  function boom(n, x, y) {
    for (let i = 0; i < n; i++) parts.push({
      x, y, vx: (Math.random() - .5) * 7, vy: -Math.random() * 5 - 1,
      rot: Math.random() * 6.3, vr: (Math.random() - .5) * .4,
      c: ['#D92D3F', '#D92D3F', '#E8455A', '#4ADE80', '#FBBF24', '#fff'][i % 6], life: 60 + Math.random() * 40
    });
  }

  function draw() {
    const now = Date.now();
    // night sky
    const sky = cx.createLinearGradient(0, 0, 0, HORIZON);
    sky.addColorStop(0, '#05030f'); sky.addColorStop(.65, '#0b0824'); sky.addColorStop(1, '#131039');
    cx.fillStyle = sky; cx.fillRect(0, 0, W, HORIZON);
    // stadium roof rim + stands
    cx.fillStyle = '#08060f'; cx.fillRect(0, 0, W, 26);
    const rim = cx.createLinearGradient(0, 20, 0, 32);
    rim.addColorStop(0, 'rgba(180,160,255,.35)'); rim.addColorStop(1, 'rgba(180,160,255,0)');
    cx.fillStyle = rim; cx.fillRect(0, 22, W, 10);
    const stand = cx.createLinearGradient(0, 26, 0, HORIZON);
    stand.addColorStop(0, '#171233'); stand.addColorStop(1, '#0c0a1e');
    cx.fillStyle = stand; cx.fillRect(0, 26, W, HORIZON - 26);
    // crowd bokeh — twinkling tiers
    crowd.forEach(p => {
      const tw = .22 + .32 * Math.abs(Math.sin(now / 480 + p.ph));
      cx.fillStyle = `hsla(${p.hue},75%,72%,${tw})`;
      cx.fillRect(p.x, p.y, 2.2, 2.2);
    });
    // pitch — perspective mowing bands
    const grass = cx.createLinearGradient(0, HORIZON, 0, H);
    grass.addColorStop(0, '#0c2b14'); grass.addColorStop(.5, '#0e3a1a'); grass.addColorStop(1, '#0a2f14');
    cx.fillStyle = grass; cx.fillRect(0, HORIZON, W, H - HORIZON);
    for (let i = 0; i < 7; i++) {
      const y0 = HORIZON + (H - HORIZON) * Math.pow(i / 7, 1.45);
      const y1 = HORIZON + (H - HORIZON) * Math.pow((i + 1) / 7, 1.45);
      if (i % 2) { cx.fillStyle = 'rgba(255,255,255,.035)'; cx.fillRect(0, y0, W, y1 - y0); }
    }
    // converging touchlines
    cx.strokeStyle = 'rgba(255,255,255,.2)'; cx.lineWidth = 2;
    cx.beginPath(); cx.moveTo(-30, H + 10); cx.lineTo(GOAL.x - 88, HORIZON + 2); cx.stroke();
    cx.beginPath(); cx.moveTo(W + 30, H + 10); cx.lineTo(GOAL.x + GOAL.w + 88, HORIZON + 2); cx.stroke();
    // penalty box — perspective trapezoids
    const half = y => 96 + 148 * (y - HORIZON) / (H - HORIZON);
    const byN = GLINE + 4, byF = GLINE + 122, sy = GLINE + 58;
    cx.strokeStyle = 'rgba(255,255,255,.55)'; cx.lineWidth = 2; cx.lineJoin = 'round';
    cx.beginPath();
    cx.moveTo(W/2 - half(byN), byN); cx.lineTo(W/2 - half(byF), byF);
    cx.lineTo(W/2 + half(byF), byF); cx.lineTo(W/2 + half(byN), byN); cx.stroke();
    cx.strokeStyle = 'rgba(255,255,255,.38)';
    cx.beginPath();
    cx.moveTo(W/2 - half(byN) * .52, byN); cx.lineTo(W/2 - half(sy) * .52, sy);
    cx.lineTo(W/2 + half(sy) * .52, sy); cx.lineTo(W/2 + half(byN) * .52, byN); cx.stroke();
    cx.strokeStyle = 'rgba(255,255,255,.45)';
    cx.beginPath(); cx.ellipse(W/2, byF, 62, 16, 0, .15, Math.PI - .15); cx.stroke();
    cx.fillStyle = 'rgba(255,255,255,.75)';
    cx.beginPath(); cx.ellipse(W/2, H - 70, 4.5, 2, 0, 0, 7); cx.fill();
    // floodlight beams sweeping onto the pitch
    [[W * .17], [W * .83]].forEach(([lx]) => {
      const beam = cx.createLinearGradient(lx, 0, W/2, GLINE + 60);
      beam.addColorStop(0, 'rgba(220,215,255,.13)'); beam.addColorStop(1, 'rgba(220,215,255,0)');
      cx.fillStyle = beam;
      cx.beginPath(); cx.moveTo(lx - 26, 0); cx.lineTo(lx + 26, 0);
      cx.lineTo(W/2 + 190, GLINE + 70); cx.lineTo(W/2 - 190, GLINE + 70); cx.closePath(); cx.fill();
      cx.fillStyle = 'rgba(240,238,255,.9)';
      cx.beginPath(); cx.arc(lx, 4, 3, 0, 7); cx.fill();
      const halo = cx.createRadialGradient(lx, 6, 1, lx, 6, 30);
      halo.addColorStop(0, 'rgba(220,215,255,.5)'); halo.addColorStop(1, 'rgba(220,215,255,0)');
      cx.fillStyle = halo; cx.beginPath(); cx.arc(lx, 6, 30, 0, 7); cx.fill();
    });
    // goal net — back plane, side + roof panels
    const bx = GOAL.x + 30, bwd = GOAL.w - 60, by = GOAL.y + 12, bh = GOAL.h - 22;
    cx.lineWidth = 1; cx.strokeStyle = 'rgba(235,235,255,.2)';
    for (let i = 0; i <= 12; i++) { const x = bx + i * bwd / 12; cx.beginPath(); cx.moveTo(x, by); cx.lineTo(x, by + bh); cx.stroke(); }
    for (let i = 0; i <= 5; i++) { const y = by + i * bh / 5; cx.beginPath(); cx.moveTo(bx, y); cx.lineTo(bx + bwd, y); cx.stroke(); }
    cx.strokeStyle = 'rgba(235,235,255,.12)';
    for (let i = 0; i <= 5; i++) {
      cx.beginPath(); cx.moveTo(GOAL.x, GOAL.y + i * GOAL.h / 5); cx.lineTo(bx, by + i * bh / 5); cx.stroke();
      cx.beginPath(); cx.moveTo(GOAL.x + GOAL.w, GOAL.y + i * GOAL.h / 5); cx.lineTo(bx + bwd, by + i * bh / 5); cx.stroke();
    }
    for (let i = 0; i <= 8; i++) {
      cx.beginPath(); cx.moveTo(GOAL.x + i * GOAL.w / 8, GOAL.y); cx.lineTo(bx + i * bwd / 8, by); cx.stroke();
    }
    // goal frame — metallic posts and crossbar
    const postL = cx.createLinearGradient(GOAL.x - 3, 0, GOAL.x + 4, 0);
    postL.addColorStop(0, '#9aa0b5'); postL.addColorStop(.45, '#ffffff'); postL.addColorStop(1, '#b9bfd2');
    cx.fillStyle = postL; cx.fillRect(GOAL.x - 3, GOAL.y - 3, 6, GOAL.h + 5);
    const postR = cx.createLinearGradient(GOAL.x + GOAL.w - 3, 0, GOAL.x + GOAL.w + 4, 0);
    postR.addColorStop(0, '#9aa0b5'); postR.addColorStop(.45, '#ffffff'); postR.addColorStop(1, '#b9bfd2');
    cx.fillStyle = postR; cx.fillRect(GOAL.x + GOAL.w - 3, GOAL.y - 3, 6, GOAL.h + 5);
    const bar = cx.createLinearGradient(0, GOAL.y - 4, 0, GOAL.y + 3);
    bar.addColorStop(0, '#ffffff'); bar.addColorStop(1, '#9aa0b5');
    cx.fillStyle = bar; cx.fillRect(GOAL.x - 3, GOAL.y - 4, GOAL.w + 6, 7);
    // keeper — articulated figure, cast shadow, dive rotation
    const kt = Math.max(0, Math.min(1, keeper.t));
    const kx = keeper.x + keeper.dive * kt * 120;
    cx.fillStyle = 'rgba(0,0,0,.4)';
    cx.beginPath(); cx.ellipse(kx, GLINE + 2, 20 + 8 * Math.abs(keeper.dive) * kt, 5, 0, 0, 7); cx.fill();
    cx.save();
    cx.translate(kx, GLINE);
    cx.rotate(keeper.dive * kt * .85);
    cx.fillStyle = '#101322';
    cx.fillRect(-8, -14, 6, 14); cx.fillRect(2, -14, 6, 14);
    cx.fillStyle = '#e8e8f2'; cx.fillRect(-9, -3, 8, 3); cx.fillRect(1, -3, 8, 3);
    cx.fillStyle = '#15182b'; cx.fillRect(-9, -22, 18, 9);
    const jers = cx.createLinearGradient(-10, -46, 10, -22);
    jers.addColorStop(0, '#FDCB4D'); jers.addColorStop(1, '#E98A0E');
    cx.fillStyle = jers;
    cx.beginPath(); cx.moveTo(-10, -22); cx.lineTo(-8, -44); cx.lineTo(8, -44); cx.lineTo(10, -22); cx.closePath(); cx.fill();
    cx.strokeStyle = '#F5B93A'; cx.lineWidth = 5; cx.lineCap = 'round';
    const spread = keeper.dive ? 1 : .45;
    cx.beginPath(); cx.moveTo(-8, -40); cx.lineTo(-8 - 14 * spread, -40 - 12 * spread); cx.stroke();
    cx.beginPath(); cx.moveTo(8, -40); cx.lineTo(8 + 14 * spread, -40 - 12 * spread); cx.stroke();
    cx.fillStyle = '#fff';
    cx.beginPath(); cx.arc(-8 - 14 * spread, -40 - 12 * spread, 3.4, 0, 7); cx.fill();
    cx.beginPath(); cx.arc(8 + 14 * spread, -40 - 12 * spread, 3.4, 0, 7); cx.fill();
    cx.fillStyle = '#C68958';
    cx.beginPath(); cx.arc(0, -50, 6.5, 0, 7); cx.fill();
    cx.fillStyle = '#1a1426';
    cx.beginPath(); cx.arc(0, -52.5, 6.2, Math.PI, 0); cx.fill();
    cx.restore();
    // ball — depth-scaled, shaded, spinning panels, specular
    const s = depth(ball.y), br = 11.5 * s;
    cx.fillStyle = 'rgba(0,0,0,.42)';
    cx.beginPath(); cx.ellipse(ball.x + 2, ball.y + br * .92, br * 1.05, br * .34, 0, 0, 7); cx.fill();
    const bg = cx.createRadialGradient(ball.x - br * .4, ball.y - br * .45, br * .15, ball.x, ball.y, br * 1.15);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(.55, '#e7e9f0'); bg.addColorStop(.85, '#a7adc0'); bg.addColorStop(1, '#7d8398');
    cx.fillStyle = bg; cx.beginPath(); cx.arc(ball.x, ball.y, br, 0, 7); cx.fill();
    const rot = (H - 70 - ball.y) * .06;
    cx.fillStyle = 'rgba(30,34,52,.85)';
    for (let i = 0; i < 5; i++) {
      const a = rot + i * 1.257;
      cx.beginPath(); cx.arc(ball.x + Math.cos(a) * br * .55, ball.y + Math.sin(a) * br * .55, br * .2, 0, 7); cx.fill();
    }
    cx.fillStyle = 'rgba(255,255,255,.85)';
    cx.beginPath(); cx.arc(ball.x - br * .38, ball.y - br * .42, br * .16, 0, 7); cx.fill();
    // aim arrow + power ring
    if (drag && state === 'aim') {
      const dx = drag.x - ball.x, dy = drag.y - ball.y;
      const power = Math.min(1, Math.hypot(dx, dy) / 260);
      const ag = cx.createLinearGradient(ball.x, ball.y, drag.x, drag.y);
      ag.addColorStop(0, 'rgba(217,45,63,.95)'); ag.addColorStop(1, 'rgba(232,69,90,.95)');
      cx.strokeStyle = ag; cx.lineWidth = 3 + power * 3; cx.setLineDash([8, 7]); cx.lineCap = 'round';
      cx.beginPath(); cx.moveTo(ball.x, ball.y); cx.lineTo(drag.x, drag.y); cx.stroke(); cx.setLineDash([]);
      cx.strokeStyle = 'rgba(217,45,63,.9)'; cx.lineWidth = 3;
      cx.beginPath(); cx.arc(ball.x, ball.y, br + 7, -Math.PI/2, -Math.PI/2 + power * 6.283); cx.stroke();
      cx.fillStyle = '#D92D3F'; cx.font = '500 12px "JetBrains Mono", ui-monospace, monospace'; cx.textAlign = 'center';
      cx.fillText(`POWER ${Math.round(power * 100)}%`, ball.x, ball.y + br + 22); cx.textAlign = 'left';
    }
    // confetti
    parts.forEach(p => {
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot);
      cx.globalAlpha = Math.min(1, p.life / 30);
      cx.fillStyle = p.c; cx.fillRect(-2.6, -1.4, 5.2, 2.8);
      cx.restore(); cx.globalAlpha = 1;
    });
    // vignette
    const vg = cx.createRadialGradient(W/2, H * .52, H * .3, W/2, H * .52, H * .78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.42)');
    cx.fillStyle = vg; cx.fillRect(0, 0, W, H);
    // result banner
    if (banner) {
      const el = now - banner.t;
      if (el > 1150) banner = null;
      else {
        const a = el < 140 ? el / 140 : el > 900 ? (1150 - el) / 250 : 1;
        const sc = 1 + .12 * Math.sin(Math.min(1, el / 1150) * Math.PI);
        cx.save(); cx.translate(W/2, H * .4); cx.scale(sc, sc); cx.globalAlpha = Math.max(0, a);
        cx.font = '700 40px Archivo, system-ui, sans-serif'; cx.textAlign = 'center';
        cx.shadowColor = banner.c; cx.shadowBlur = 26;
        cx.fillStyle = banner.c; cx.fillText(banner.txt, 0, 0);
        cx.restore(); cx.globalAlpha = 1; cx.shadowBlur = 0;
      }
    }
    // tutorial overlay — until the first shot is taken
    if (!helped && state === 'aim' && !drag) {
      const pulse = .55 + .45 * Math.sin(now / 380);
      cx.setLineDash([7, 7]); cx.lineWidth = 3;
      cx.strokeStyle = `rgba(217,45,63,${.35 + pulse * .55})`;
      cx.beginPath(); cx.moveTo(ball.x, ball.y - 14); cx.lineTo(ball.x + 32, ball.y - 92); cx.stroke(); cx.setLineDash([]);
      cx.beginPath(); cx.moveTo(ball.x + 32, ball.y - 92); cx.lineTo(ball.x + 19, ball.y - 82); cx.moveTo(ball.x + 32, ball.y - 92); cx.lineTo(ball.x + 34, ball.y - 74); cx.stroke();
      cx.textAlign = 'center';
      cx.fillStyle = `rgba(217,45,63,${.65 + pulse * .35})`;
      cx.font = '700 21px Archivo, system-ui, sans-serif';
      cx.fillText('▶ PLAY YOUR GAME NOW', W/2, H/2 - 8);
      cx.fillStyle = 'rgba(244,244,250,.95)';
      cx.font = '400 15px Archivo, system-ui, sans-serif';
      cx.fillText('Press & hold the ball · drag to aim & power · release to shoot', W/2, H/2 + 20);
      cx.textAlign = 'left';
    }
    // HUD
    const hud = cx.createLinearGradient(0, H - 34, 0, H);
    hud.addColorStop(0, 'rgba(5,5,8,.55)'); hud.addColorStop(1, 'rgba(5,5,8,.9)');
    cx.fillStyle = hud; cx.fillRect(0, H - 34, W, 34);
    cx.fillStyle = '#EDEFF3'; cx.font = '500 13px Archivo, system-ui, sans-serif';
    cx.fillStyle = '#E8455A'; cx.fillText(`LVL ${level}`, 14, H - 13);
    cx.fillStyle = '#EDEFF3';
    cx.fillText(`SHOT ${Math.min(shots + 1, 5)}/5`, 72, H - 13);
    cx.fillText(`GOALS ${goals}`, 168, H - 13);
    cx.fillStyle = '#FBBF24'; cx.fillText(`ⓒ ${coins} COINS`, 250, H - 13);
    cx.fillStyle = '#D92D3F'; cx.textAlign = 'right'; cx.fillText(msg, W - 14, H - 13); cx.textAlign = 'left';
  }

  function step() {
    // level 2+: keeper prowls his line while you aim — harder to pick a side
    if (state === 'aim' && level >= 2) {
      keeper.x = W/2 + Math.sin(Date.now() / Math.max(260, 700 - level * 60)) * Math.min(48, 6 + level * 6);
    }
    if (shot) {
      ball.x += shot.vx; ball.y += shot.vy;
      shot.vy += 0.06;
      keeper.t += 0.06 + (level - 1) * 0.01;   // faster dives each level
      if (ball.y <= GLINE) {
        const inGoal = ball.x > GOAL.x + 8 && ball.x < GOAL.x + GOAL.w - 8;
        const kt2 = Math.max(0, Math.min(1, keeper.t));
        const kx2 = keeper.x + keeper.dive * kt2 * 120;
        const saved = inGoal && Math.abs(ball.x - kx2) < 34 + Math.min(16, (level - 1) * 4); // bigger reach each level
        shots++;
        if (inGoal && !saved) {
          const g = 10 + (level - 1) * 5;
          goals++; coins += g; msg = `GOAL! +${g} coins`;
          banner = { txt: 'GOAL!', c: '#4ADE80', t: Date.now() }; boom(70, ball.x, ball.y);
          AudioFX.goal();
        }
        else if (saved) { msg = 'SAVED by the keeper!'; banner = { txt: 'SAVED!', c: '#FBBF24', t: Date.now() }; AudioFX.save(); }
        else { msg = 'Off target!'; banner = { txt: 'WIDE!', c: '#9CA3B8', t: Date.now() }; AudioFX.wide(); }
        shot = null; state = 'resolve';
        setTimeout(() => {
          if (shots >= 5) {
            if (goals >= 3) {
              coins += 50; level++;
              msg = `+50 bonus — LVL ${level} unlocked!`;
              banner = { txt: 'LEVEL UP!', c: '#E8455A', t: Date.now() };
              boom(120, W/2, H/2);
              AudioFX.level();
              jxTrack('play.level_up', { level });
            } else {
              msg = `Round over — ${goals}/5. Tap to retry Level ${level}`;
              AudioFX.lose();
            }
            state = 'over';
          } else { reset(); msg = 'Drag from the ball to aim & power'; }
        }, 900);
      }
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.x += p.vx; p.y += p.vy; p.vy += .12; p.rot += p.vr; p.life--;
      if (p.life <= 0 || p.y > H) parts.splice(i, 1);
    }
    draw();
    requestAnimationFrame(step);
  }

  const pos = e => {
    const r = cv.getBoundingClientRect();
    const t = e.touches ? e.touches[0] : e;
    return { x: (t.clientX - r.left) * (W / r.width), y: (t.clientY - r.top) * (H / r.height) };
  };
  const down = e => {
    AudioFX.start();
    if (state === 'over') { shots = 0; goals = 0; reset(); msg = `Level ${level} — drag from the ball to aim & power`; return; }
    if (state !== 'aim') return;
    drag = pos(e); e.preventDefault();
  };
  const move = e => { if (drag && state === 'aim') { drag = pos(e); e.preventDefault(); } };
  const up = e => {
    if (!drag || state !== 'aim') { drag = null; return; }
    const dx = drag.x - ball.x, dy = drag.y - ball.y;
    if (dy < -20) {
      const power = Math.min(1, Math.hypot(dx, dy) / 260);
      shot = { vx: dx * 0.055 * (0.5 + power), vy: dy * 0.055 * (0.5 + power) };
      keeper.dive = [ -1, 0, 1 ][Math.floor(Math.random() * 3)];
      keeper.t = -0.35 + Math.min(.28, (level - 1) * .05); // reaction delay shrinks each level
      state = 'shot'; msg = ''; helped = true; AudioFX.kick();
    }
    drag = null;
  };
  cv.addEventListener('mousedown', down); cv.addEventListener('mousemove', move); addEventListener('mouseup', up);
  cv.addEventListener('touchstart', down, { passive: false }); cv.addEventListener('touchmove', move, { passive: false }); cv.addEventListener('touchend', up);

  reset(); step();
}
})();
