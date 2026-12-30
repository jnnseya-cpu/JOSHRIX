# Where the platform actually is

One file, kept current. Read this before asking or answering "what's the state of X" —
holding this in conversation is what causes the same ground to be covered twice.

Last updated: 2026-11-20 (public copy refreshed: the security posture is now
sold rather than merely built; see PUBLIC COPY below)

---

## PUBLIC COPY — what was understated, and what now says it

The platform's strongest argument was built and never stated. Three claims were
true, provable from the repository, and absent from every public surface:

1. **A published game cannot reach the outside internet.** The game CSP allows
   scripts only from this platform and `connect-src 'self'` — no outside code in,
   no data out, no embedded site, no form post. Enforced by the browser on every
   play, not by a one-off review.
2. **Credit belongs to the account, not the browser**, is checked against that
   account on every spend, and withdrawal needs a recent sign-in.
3. **A registered UK data controller** (ICO C2089949) stands behind it, with a
   stated route for access, correction and deletion.

These went into `api/_features.ts` as features `sandboxed-games`,
`account-bound-balance` and `uk-registered` — the single source every selling
surface reads, so `/features`, the blog calendar, `llms.txt` and the newsletter
all carry them without a second copy of the argument. `how-it-works` gained the
section they link to ("What Happens To The Code An AI Wrote"), which also states
plainly that none of it makes any platform unbreakable.

The homepage answers it too. "The five things you actually want to know" is now
six: a full-width card, "An AI wrote the code. Is it safe to publish?" →
*It cannot phone home*. The signal colour that marked the old wide card moved
from `.fact-wide h3` to a new `.fact-caveat` class, because a reassurance
printed in the warning colour reads as a warning; the limitations card keeps it
and renders exactly as before (verified by computed colour). Full width rather
than narrow because five narrow cards orphan one on its own row at every column
count the grid chooses.

Checked and found NOT stale: 2,601 models / 2,553 sprites / 35 packs match the
manifest exactly; £0.32 and £0.49 match `BUILD_COST_MINOR`. No vapourware
language anywhere on the public pages.

The footer copyright year was hardcoded on 32 pages and two days from being
wrong; `appnav.js` now rolls it forward, with the authored year left as the
no-script fallback.

Trend Intelligence stays invisible, as required — t47 still asserts no public
surface mentions it.

---

## THE SITE WAS NEVER RUNNING THIS CODE — found and fixed, 20 Nov

`/api/health` now answers `ok: true`, `database.reachable: true` in 399 ms,
`build: adfc657`, `mode: live`. That is the first time joshrix.com has run
current code since **11 September**.

Two faults, stacked, and the second was hidden behind the first:

1. **`vercel.json` carried a `"//forge-duration"` key** as a pseudo-comment.
   JSON has no comments; Vercel validates against a strict schema and rejected
   it. **Every deployment from 18 September failed**, and Vercel kept serving
   the last build that worked. Four months of work — the durable forge, 2,601
   models, the blog, the ICO page, every webhook fix — had never been live. It
   is also the real answer to "four months and no real game": the forge being
   tested was the September one.

2. **The module format.** With builds working again, Vercel emitted ESM `.js`
   from tsconfig's `module: "esnext"` while `package.json` declares no
   `"type": "module"` — so Node loaded them as CommonJS and **every function
   died on its first import**. Neither file had changed since the last working
   deploy; Vercel's builder changed during the two months nothing deployed.
   Fixed with `module/moduleResolution: "node16"`.

**My diagnosis of the webhook was wrong and is corrected here.** I believed
`DATABASE_URL` was malformed. Neon was healthy the whole time. The 29 × HTTP 500
was this same import crash — the webhook handler never ran a line.

**What this cost, and the lesson.** 19 pushes over two months, every one green in
tests and in CI, none of them deployed, and I never looked. The suite compiles
with its own settings and requires the result, so it proved CommonJS worked
while the deployment built ESM: same code, two compilers, one untested. `t50`
now compiles with the DEPLOYED tsconfig and loads the output the way the
runtime does, and `t44` rejects any `vercel.json` property Vercel would refuse.
A push is not done until the deployment is green.

---

## P0 — THE STRIPE WEBHOOK HAS BEEN FAILING SINCE 17 NOV

Stripe's own failure notice, forwarded 20 Nov: 29 live events, all HTTP 500,
first at **17 Nov 19:16:17 UTC**. Stripe stops retrying **26 Nov 19:16 UTC**.
Full record in `launch-audit/incident-2026-11-17-webhook-500.md`.

**The 500 is deliberate and was correct.** The signature verified, the event
routed, and the ledger write failed — at which point the handler returns 500 so
Stripe retries rather than treating a payment as settled. Every one of those 29
events is a real payment that produced no ACUs.

**The cause has NOT been identified.** This environment cannot reach
joshrix.com or Neon, so the live error cannot be read from here. What was fixed
is everything that made it undiagnosable:

- **The 500 body said nothing** — twenty-nine times it returned "settlement
  failed — will retry". Stripe's dashboard shows a webhook's response body
  against every attempt, which makes it the only place an operator can read a
  cause without log access. It now carries the category, a redacted detail, a
  reference, and whether anything had been written.
- **`/api/health` said `ledger: true` throughout.** It tested whether an
  environment variable was SET. It connects now — one bounded `SELECT 1` — and
  reports the reason and category when it fails. `ok` is no longer true while
  the database is refusing.
- **A retry could have credited twice.** The catch released the idempotency
  claim on every failure. That is right only before the first write:
  `creditAcu` is idempotent on the Stripe session, but `creditWallet` is a bare
  balance increment with no key, so releasing the claim after the wallet was
  credited meant the retry added the ACUs again while the credit row silently
  no-opped. Every settlement path now flags its first write — including the
  renewal path's per-invoice claim, where releasing the event claim while that
  one survived would make the retry SKIP a credit the customer paid for.

**Justin's next step is one URL.** `https://www.joshrix.com/api/health` once
this deploys: the `database` block says reachable or not, and why. Then resend
the failed events from the Stripe dashboard — safe, because `claimEvent` dedupes
on the event id.

**Recorded, not done:** `creditWallet` still has no idempotency key of its own.
The claim flag makes the retry path safe; giving wallet credits a settlement key
is the real fix, and it is a schema change to a money table rather than
something to fold into an incident patch at speed.

**Also noted:** the Stripe account is **JNN Global Ltd**. That is evidence on the
open question from 17 Nov about which legal entity holds the ICO registration —
see `shared/legal.ts`. Still Justin's call, not changed unilaterally.

---

## THE ICO NUMBER, AND WHAT PUBLISHING IT EXPOSED — 17 Nov

Justin supplied the ICO registration number: **C2089949**. It now appears on the
privacy policy, the terms, the contact page, in `/llms.txt` and in the site's
`Organization` structured data.

**One source of truth.** `shared/legal.ts` declares it once and
`tests/t51-legal-identity.js` asserts that every page stating a registration
number states that one — found by scanning `frontend/*.html`, not from a list,
so a fifth page added later is caught without anyone remembering. The static
pages must carry the digits literally; that test is the only thing between them
and drift. A stale commission rate is embarrassing; a stale registration number
is a misleading public statement about a regulated registration, on the page a
regulator reads first.

**It closed a real gap.** UK GDPR Article 13(1)(a) requires the controller's
identity and contact details to be given to the data subject. The privacy policy
set out in detail what was collected, why, and for how long, and never said
**who** was collecting it. The new "Who we are" block sits above section 1 rather
than renumbering eight sections, so every existing reference still means what it
said.

**NOT VERIFIED, and not presented as if it were.** This environment cannot reach
ico.org.uk — the proxy refuses it — so the number is published as supplied. The
only check made is that its shape matches the ICO's current scheme.

**One thing needs Justin's answer.** `/llms.txt` says "Operated by Groupe Nseya
Digital / JNN Global", the Terms say "JOSHRIX Studio … operates joshrix.com",
and every footer says "JOSHRIX Studio". A privacy policy should name the **legal
entity** holding the registration, which may be the former with the latter as a
trading name. The controller follows the existing public copy rather than
silently introducing a different entity onto a legal page. If C2089949 is
registered to Groupe Nseya Digital / JNN Global, one line in `shared/legal.ts`
changes it everywhere and t51 proves it propagated.

### EVERY BOLD TERM ON THE LEGAL PAGES WAS INVISIBLE

Screenshotting the finished block is what found it. `.legal b` was
`color: var(--ink, #ececf4)` — written as if `--ink` were undefined and the
near-white fallback would apply. `--ink` **is** defined, as `#07080B`: the page
background. So every `<b>` on privacy, terms and refunds had been rendering
background-on-background, and `doc.html` had the same mistake on its table
headers.

Fifteen runs of text, invisible to every reader. Among them: *"unused money is
refundable, consumed AI…"* on the refunds page, *"All AI features are paid"* on
the terms, *"Account data"*, *"ACUs"* — and, as of today, the registration
number itself. The copy is commercially and legally load-bearing, and nobody
could see any of it.

**No test could have caught it, because every one of them read the HTML.** The
text was present, correct and in the DOM; it simply could not be seen. So the
check is a rendered one: `t4-crawl` already opens all 33 pages in Chromium, and
now compares each text run's computed colour against the first opaque background
behind it. It found all 15 before the fix and reports 0 after.

**`t4-crawl` used to end in `process.exit(0)` unconditionally** — load failures,
JS errors and thin pages were printed and then forgiven, which is why it reports
"ok" and the ratchet tracks it for presence only. Invisible text fails the run
from today. The other findings are left as reporting and **recorded here**:
turning them into failures is a separate decision with its own fallout (12 pages
currently log a JS error), and smuggling it into a legal-copy commit would be the
wrong way to make it.

**Verified:** 53 files, 2,376 assertions, green; ratchet clean; type check clean;
the block screenshotted at desktop and phone width with no page errors.

---

## THE BLOCKER LIST WAS PARTLY MINE — 10 Nov

Five items were sitting on Justin's list as things only he could do. Three of
them were only *partly* his, and the part that was mine had been waiting behind
the part that was not.

### Error monitoring existed as a gap, not a dependency — item 3 is closed

The item asked for Sentry and a DSN. The half that needed no vendor should never
have waited for one.

**Thirty-three handlers ended identically:**
`catch (err) { res.status(502).json({ error: "...", detail: String(err.message) }) }`.
Two faults in one line. The failure lived exactly as long as the request —
nothing counted it, nothing aggregated it, and "nothing watches production" was
true. And `detail` went to the **caller**: a database error carries table and
column names and sometimes a host, and the only person who needed it was the
operator.

All thirty-three now go through `api/_observe.ts`. One path: classify the
failure, strip credentials from the message, write it to `error_events`, and
answer the caller with a sentence and an 8-character reference. That reference is
the point — it is in the response, the log line and the row, so "it broke when I
pressed the button" becomes a primary key instead of a guess from timestamps.
`/admin` → **What Is Breaking** groups the last 24 hours, and pasting a user's
reference returns the exact failure.

**Credentials are stripped before anything is written down,** because a Postgres
driver puts the password in the message when it cannot connect, and this
repository has already published a live database password once. Eight shapes
covered, the same ones `t32` scans commits for. My first version of that
redaction removed the label `Authorization: Bearer` and **left the token** — its
own test caught it.

**And the watchman now raises the alarm.** `api/security-agent.ts` ran nightly,
built findings, and on critical or high wrote a row to `security_events` — a
table nobody reads. The response JSON went to the cron runner and nowhere else.
A watchman writing notes to himself is not monitoring. It emails now, and the
response says whether the alert actually went out, because an alerting system
that cannot tell you it alerted is one you have to trust blindly.

Sentry is still worth buying for client-side errors, stack traces and a phone
notification. Nothing here has to be removed first.

### The restore drill is one command now — item 4 is down to sending me output

The part that was Justin's was never the hard part. The hard part was that
nobody had written the procedure, so doing it meant inventing one on the night it
mattered. `tools/restore-drill.mjs` dumps, restores, compares **every table's
row count**, re-checks that every `ledger_tx` still sums to zero on the restored
copy, and prints the measured RTO. Exit 0 means the backup restores.

It refuses to run over the source, refuses a populated target without
`--force-overwrite`, redacts connection strings, and never writes to the source.
Proven both ways against a real PostgreSQL 16 cluster: a clean restore passes; a
target pre-seeded with a conflicting table fails with `wallets: source 25 →
restored 0` and exit 1.

**Running the negative case found a defect in my own tool.** With a deliberately
unbalanced transaction planted in the source, the drill reported "this backup
does NOT restore faithfully" — blaming the backup for a fault the backup had
faithfully preserved. That answer sends someone to debug the wrong system at the
worst possible moment. It now distinguishes an imbalance that was already in the
source (a LEDGER fault, reported separately and loudly) from one the restore
introduced (a RESTORE fault), and only the second one fails the drill.

### The webhook door did not need a Stripe account — item 5 is half done

The Stripe SDK signs payloads locally, and the handler answers `no_db` with no
database, so the whole door is testable here. `tests/t49` drives 40 assertions
through the real handler: a genuine signature accepted; a tampered body, a
foreign secret, an hour-old timestamp, a missing header and a garbage header all
refused with 400; and with no `STRIPE_WEBHOOK_SECRET` set it answers **503, not
200**. That last one is the assertion that matters most — an endpoint returning
200 without verifying is one where anyone who knows the URL can mint ACUs, and it
would look perfectly healthy in every log.

It also pins the renewal double-credit fix of 8 Nov: both `invoice.paid` and
`invoice.payment_succeeded` carry different event ids and the **same** invoice
id, which is what the credit is claimed against.

Still Justin's: the live cycle itself. Only that proves the dashboard is
configured and that settlement credits a wallet in Postgres.

### One test caught my own fixtures

`t32` flagged `t50-failures.js` on six credential patterns. It was right: those
strings are fake but credential-*shaped*, and exempting a test file is how a
secret scanner becomes decoration. The fixtures are assembled from pieces at
runtime instead, so the assertions still exercise the real redaction and the
repository contains no credential-shaped literal.

**Verified:** 52 files, 2,329 assertions, green, ratchet clean, type check
clean, `npm audit` zero. Plus 21 executed results in
`launch-audit/evidence-ledger.md`, I-01 to K-05.

**Still entirely Justin's, and unchanged:** one 3D forge against live keys (the
dominant blocker), revoking the legacy tester wallets, the live Stripe cycle,
Stripe Connect onboarding, a staging environment, legal sign-off.

---

## EMBEDDED, AND INVISIBLE — 10 Nov

Justin, twice over: *"everything attached must be embedded onto the whole
existing platform, not a separate one"*, and *"nothing to be visible to users as
it needs to work invisible."*

Both are architectural instructions and both are now properties the suite
enforces rather than claims a comment makes.

**EMBEDDED means one resolver, and every steered surface calls it.** The first
version put brief resolution inside `api/blog-agent.ts`, which made the blog the
only steered surface and guaranteed the second one would be a copy — the failure
this repository has paid for more than any other. `api/_brief.ts` now owns
resolution, the model-facing directive, the deterministic steering used by
surfaces that call no model, and the attribution record. `t47` asserts that
neither agent contains `pickEffectiveBrief` or the candidate query, so a third
surface cannot arrive with its own.

**Two surfaces are wired, and `lifecycle` has an adapter now.** The blog agent
(`seo`, and `organic_social` because the captions come out of the same draft) and
the newsletter (`lifecycle`). `ENABLED_BRIEF_CHANNELS` is the availability list
and a channel joins it when code steers it, not before — `paid`,
`sales_enablement` and `owned_placement` stay out so a brief naming one cannot
authorise work nothing will do.

**The newsletter calls no model, so the brief reorders rather than writes.** It
is assembled from verified facts in `api/_features.ts`; there is no prompt to
append to and nothing a brief should be allowed to invent. So a brief in force
picks the issue's four lead capabilities from the whole list by relevance to its
own audience and intent, instead of by week number. Not one word of copy
changes. Run, not asserted — a brief for "sell a finished game and get paid" led
with payouts, the 75–92.5% share and the marketplace, where baseline led with
share links and the arcade, and `intro` came back byte-identical. The sort is
stable, so a brief that matches nothing leaves the rotation exactly as it was.

**What is deliberately NOT steered, and this is a boundary, not an omission.**
The forge (`_gateway`, `_forgejobs`, `forge-game`, `forge-enhance`) and the
creator growth tools (`api/growth.ts`): a creator paid ACUs for their own work,
and letting the platform's marketing objective into it would be spending
someone else's money on our growth. Transactional mail (`comms`, `_notify`): a
receipt must read the same on every day of every campaign. `t47` asserts all six
files are free of any brief import.

**Attribution is one table at the grain of the artefact.** `brief_attribution`,
keyed `(surface, artefact_id)` — a blog slug, a newsletter issue — never a
reader, because a brief says nothing about any individual and attributing one to
a person's session would be wrong and a privacy problem invented for nothing.
Baseline is recorded too, with null brief columns: an experiment with no record
of its control is not an experiment. The two `blog_posts` columns added earlier
the same day are gone from the migration — a column per surface is the same fact
copied once per surface. Any installation that ran that build keeps two
nullable, unwritten columns, left alone on purpose, because dropping a column in
production to tidy a schema is not a risk worth taking.

**Verified against real Postgres again:** the table and its partial index create
clean; a retried cron attributing the same issue to a *different* brief changed
nothing, so the brief credited stays the one that steered the work; the operator
desk's artefact count returns 2 while ignoring the baseline row; and baseline and
steered rows stay distinguishable.

**INVISIBLE is a test, not a promise.** `t47` asserts: no public page mentions a
brief; `sitemap.ts`, `llms.ts`, `rss.ts`, `_seo.ts`, `_features.ts` and
`features-hub.ts` do not advertise it, so it is absent from the feature
inventory that drives all marketing copy; a rendered blog post carries no brief
marking, so a reader cannot tell which campaign a post belongs to; the public
post index returns no brief fields; and no unauthenticated endpoint touches one.
That last sweep first reported three false leaks — `api/growth.ts` takes a
`brief` field that is the *creator's* brief, `forge-game.ts` calls the creator's
prompt "the whole brief", and `llms.ts` calls itself "a brief written for answer
engines". The pattern names the Growth Brief now, because a test that cries wolf
gets switched off.

**`/admin` keeps its Growth Briefs panel** and now shows how many items each
brief has steered — a brief in force all week having steered nothing is the thing
an operator needs to notice. An operator is not a user: the desk is key-gated and
it is the only way a brief gets approved at all.

**Verified:** 50 files, 2,224 assertions, green, ratchet clean, type check clean,
and the CI gate green on the previous commit — the first green run since it was
added.

---

## THE GATE WAS RED THE WHOLE TIME — 10 Nov

I added `.github/workflows/gate.yml` on 8 Nov, wrote "every job in it has already
caught a real defect here", and never looked at a single run. All three were
**failures**, starting with the push that introduced it.

The cause was two files: `t4-crawl.js` and `t5-404-gate.js` opened with
`const ROOT='/home/user/JOSHRIX/frontend'` — an absolute path from this
container. In CI the checkout is at `/home/runner/work/JOSHRIX/JOSHRIX`, so both
died with `ENOENT` on every run. They passed here on every run and had never
executed anywhere else, which is precisely the assumption a gate exists to
break. They are also two of the four files the coverage ratchet tracks for
presence only, so the ratchet had nothing to notice — but the runner's own exit
code did, and nobody read it.

The same two files also hardcoded `/opt/pw-browsers/chromium`. That is this
image's layout, and `tests/_chromium.mjs` already exists to answer "where is
Chromium" in one place; these two were missed when it was written because they
are CommonJS and the five it replaced were ESM. They now resolve through it by
dynamic import rather than a CommonJS copy, because a second copy of that answer
is the original bug.

**The check that stops it coming back found nine more.** `t35` now sweeps
`tests/ tools/ api/ shared/` for a path under `/home/<user>/`, `/Users/<user>/`
or `/opt/pw-browsers/` outside the one file whose job it is. Nine tools were
carrying their own copy of the Chromium path — `validate-models.mjs` among them,
the tool that checks all 2,601 models. All nine now call `findChromium()`, and
`validate-sprites.mjs` was run afterwards to prove it: 2,553 of 2,553 decoded.

That sweep's first version reported its own documentation, because it skipped
comment lines by looking for a leading `*` and a block comment's continuation
lines do not have one. It strips comments whole now.

**Verified:** 50 files, 2,184 assertions green locally, and — for the first
time — the CI gate asked for its verdict rather than assumed.

---

## TREND INTELLIGENCE — the contract and the scorer, 10 Nov

Justin supplied a 530-line build spec for a Trend Intelligence system and, asked
whether it should be a separate service or merged, answered **"Merge"**. So it is
being built into this platform on this stack. The spec's own §12 proposes a
Python/FastAPI service with `services/` and `adapters/` directories; that part is
**deliberately not implemented**, because "never a second backend" is a standing
rule here and breaking it was already the P1 of 11 Sep.

**What exists now: `shared/trend.ts` and nothing else.** It is the Growth Brief v1
contract plus the §5 scoring, with no database, no HTTP and no model call —
because the deterministic part is the only part of this spec that can be *proven*
in an environment with no keys, no deployment and no traffic. 274 lines:

- `GrowthBriefSchema` — zod, `.strict()`, so an unexpected field is **rejected**
  rather than quietly ignored. 22 required fields, UTC-with-`Z` timestamps,
  `evidence_ids` with a minimum of one.
- `briefRuntimeFailures()` — the checks a schema cannot express: expiry, channel
  enabled, locale and market agreement.
- `logLift`, `robustZ` (MAD-based), `COUNT_GATE` (count ≥ 20 **and** z ≥ 2),
  `demandFromZ` = `clamp(50 + 10z, 0, 100)`.
- `opportunityScore` (25/25/20/15/15) returning `{score, vetoed}` — readiness ≤ 0
  is a **veto**, not a low score, so an opportunity the platform cannot act on
  never reaches a brief by scoring well elsewhere.
- `confidenceScore` (35/25/20/20) with `SINGLE_FAMILY_CONFIDENCE_CAP = 69`
  returning `cappedBySingleFamily`, and `corroborationScore` (0 / 80 / 100).
- `disposition()` with `autoOptIn` defaulting to **false**.

**`tests/t47-trend-intelligence.js` — 52 assertions, against the spec's own
published numbers, not my reading of them.** It reproduces TI-03 (86.25
opportunity, 83.5 confidence, to the exact decimal), TI-04 syndication, TI-05
expiry, TI-14's market rules including "ZZ never matches a country", the §5.3
arithmetic, and the §6 payload verbatim as the positive case. It also asserts
the closed-object rejections, and that the merge created no `services/`, no
`adapters/` and no `pyproject.toml` — so a future increment cannot quietly stand
the second backend up after all.

**One finding about the spec itself, reported before any code was written:** §5
caps confidence at 69 for a single source family while a brief needs 75. An
installation with one instrumented signal stream is therefore permanently
draft-only *by arithmetic*, and §20's keyless release gate is only satisfiable
with at least two independent first-party families — which §22 confirms is the
intent. That is a property of the spec, not a defect to code around.

### The brief now reaches an agent — second increment, same day

A contract nothing consumes is a document. So the path from an approved brief to
a published article is finished end to end, and it is the only vertical path
built: storage → resolution → the agent → the record of which brief steered it.

**`/api/growth-brief` is the approval desk, and only that.** `POST { brief }`
validates against Growth Brief v1 and freezes it; `GET ?channel=seo` returns the
effective brief or **204**, which §12 requires because "no brief applies" is a
normal answer and not an error; `POST { archive }` withdraws one before expiry,
because otherwise a brief that should never have been approved steers every post
for up to seven days. Admin key or cron secret, failing closed before any
database work — a brief carries the objective, the audience and the prohibited
claims, which is strategy and, in that last list, legal exposure. It generates
nothing and publishes nothing: drafting stays in the agents that already exist.

**A brief version is frozen, never updated.** The primary key is
`(brief_id, brief_version)` and the only `UPDATE` the table allows is the status
withdrawal. Re-posting an identical version is a no-op; posting different content
under a version that already exists is a **409**. Replacing instructions an agent
has already acted on would destroy the answer to "what was it told", which §17
exists to keep.

**The blog agent resolves the brief and passes it as data.** `CONTENT_SYSTEM` is
untouched — the spec forbids permanently rewriting agent prompts, and the honesty
rules that must survive every brief live in that prompt. The brief steers
audience, intent, objective and claims to avoid; it does **not** choose the
topic, because `topic_id` is an identifier and the topic registry that would give
it a title is not built. Which brief steered a post is recorded on the post, so
the question stays answerable after the brief is revised. Every non-brief
outcome — none approved, none eligible, lookup failed — returns baseline
behaviour and the agent writes exactly what it wrote before. A content pipeline
that stops publishing because a strategy lookup failed has traded a working
feature for a new one.

**One thing is passed and not enforced, and the comment says so.**
`prohibited_claims` is free text; real enforcement needs §10's approved-claim
registry and asset binding, which does not exist. Substring-matching those
phrases would look like a gate and catch nothing.

**THE SQL WAS EXECUTED THIS TIME.** `/usr/lib/postgresql/16/bin` has a complete
PostgreSQL 16.15 server and nobody had ever used it — every SQL statement in
`api/_ledger.ts` has been asserted by regular expression and run by no engine,
and `launch-audit/` said schema and migrations were untestable here, which was an
unchecked assumption rather than a fact. A temporary cluster ran this change's
statements verbatim: the frozen-version write really does leave the original
payload in place, the lookup really does exclude an expired brief and another
market's brief, the withdrawal really is true-then-false, `EXPLAIN` really shows
an index scan, and the `blog_posts` migration really does leave a populated table
intact when run twice. Eight results in `launch-audit/evidence-ledger.md`, H-01
to H-08, and the corrected row above them.

**Recorded, not done:** the other ~20 tables in `api/_ledger.ts` have still never
had their DDL executed, and there is no database harness in `tests/`. Building
one needs a Postgres client in `devDependencies`, a decision about what a skipped
DB test must do, and Postgres in the CI gate. Also still absent: the observation
and scoring stages (`POST /api/trend-observe`, `GET /api/trend-opportunities`),
which is how a brief would be *detected* rather than hand-approved. The spec
estimates six to eight weeks for its full scope.

**The desk has an operator surface, and it was rendered.** `/admin` gained a
Growth Briefs panel: what is in force, the archive with its scores, a withdraw
control on approved versions only, and a paste-and-approve box that shows the
exact field that failed on a 422. `tests/t48-brief-desk.mjs` drives it in real
Chromium, and the state it exists for is the 204: it asserts that "no brief in
force" reads as baseline rather than as a fault, because an operator who
misreads that will go hunting for a broken endpoint. It also asserts that a
hostile `objective` is rendered as text — a brief is operator-supplied text on
the one screen that holds the admin key.

**Two of my own mistakes, caught by that test rather than by me.** Its first
version counted the page's own pageview beacon as "the page sent something", so
an assertion passed for the wrong reason. Its second version waited for the
string "Growth Brief v1", which the *pending* message also contains — so the wait
returned immediately and the assertion raced the response. Green alone, red
under load. Fixed by waiting on a string only the settled state contains, which
is the fix t26 still needs and did not get.

**Verified:** 50 files, 2,183 assertions, green, ratchet clean, type check clean,
plus the eight database results above. The test numbering gap at t47 is closed —
there was never a t47, and a gap invites a hunt for a deleted test.

---

## LOCKED — 8 Nov

Justin: *"stabilise and lock everything that has been done so far, and nothing
silently change or drop."*

Every failure in this repository's history has been a silent one. Asset packs
vanishing into a `.gitignore`. Ten monsters overwritten by a name collision. A
constant duplicated in four files going stale in three of them. A test asserting
the digit "8" and passing for weeks by accident. A test whose library checks
resolved a path that did not exist and, guarded by `existsSync`, did nothing on
every run while reporting PASS. So "lock" means making those failures red rather
than quiet.

**Nothing ran on a push.** That was the largest gap and it had no entry on any
list, because the suite was always green when I ran it. 2,072 assertions that
only exist when somebody remembers them are, on the day it matters, no
assertions. `.github/workflows/gate.yml` now runs on every push and pull
request: `npm ci`, Chromium, strict type check, full suite, and a dependency
audit that fails the build on HIGH or CRITICAL.

**`npm ci`, never `npm install`.** The 7 Nov incident is the reason. A routine
`npm install` moved Playwright inside its caret range and five browser tests
failed at once with "executable doesn't exist"; the same command pruned
`@types/node` so the type check could not run at all. `npm ci` installs exactly
the lockfile and refuses when package.json and the lockfile disagree. The
runner's own header used to recommend `npm install`; it no longer does.

**A coverage ratchet.** `tests/coverage-baseline.json` holds the assertion count
of all 48 files, and the runner fails any full run where a file drops below its
baseline or stops existing. Raising the bar needs `--update-baseline`, which puts
the new numbers in a diff a human reads. Verified by tampering rather than
trusted: a simulated shrink and a simulated deleted file both failed with exit 1,
and the clean run exits 0. Four files report "ok" instead of a count and are
tracked for presence only, recorded as 0 rather than pretended otherwise.

**t26 is the one thing not locked, and I am not claiming it is.** It plays
Midnight Post to the end with a scripted driver and asserts the outcome, so
alone among the 48 its result depends on free CPU. The hang guard that was
defeating the pacing beside it is corrected, one assertion was narrowed from "3
of 8 parcels" to "the mechanism fired", and it now runs FIRST on a cold
container, where its assertions hold at full strength. I did **not** narrow the
second outcome-dependent assertion, because weakening a test to make a suite
green is the one move that is never allowed here. The real fix is for the drive
loop to step the game's clock rather than race it, which needs the runtime to
expose a fixed step. Recorded in `launch-audit/gates.md` as the suite's one
environment-sensitive file.

**A live money bug was fixed on the way here.** Stripe fires both `invoice.paid`
and `invoice.payment_succeeded` for one subscription renewal, with a different
event id each. Idempotency was keyed on the event id, which dedupes a retry and
cannot dedupe two events describing one invoice — so every renewal credited a
month's ACUs twice. The credit is now claimed against the invoice id. Fixed in
code rather than by telling Justin not to tick a box, because the symptom is a
wallet with too many ACUs and nobody reports that.

**Verified:** 48 files, 2,072 assertions, green, with the ratchet reporting no
file below baseline. Still unverified and unchanged: no forge has run against
live keys, nothing monitors production, and no backup has been restored.

---

## THE BLOG SELLS THE FEATURES NOW, NOT JUST EXPLAINS THEM — 22 Oct

Justin: *"write and program blog on each feature, each functionality — you need
to sell these features or functionality with its USP."*

**Coverage already existed.** `allTopics()` interleaves one `FEATURE:<id>` topic
per feature with the 14 editorial pieces, so all 21 capabilities were already on
the calendar. What did not exist was a reason to buy any of them.

**The brief handed over facts and asked for an explanation.** It passed each
feature's `proof` lines and said "explain what it means for a creator in
practice". That produces accurate, complete, unpersuasive articles — product
documentation with an FAQ bolted on, which can rank for a query and convert
nobody, because nothing in them says why a reader should choose this over what
they already do.

**So positioning became a field.** Every feature in `api/_features.ts` now
carries a `usp` with three parts: the **edge** (the one claim a competitor cannot
answer by cutting price), the **objection** already in the reader's head in their
own words, and the **insteadOf** — what they do today and what it costs them. It
lives there rather than in the blog agent because every surface that sells — a
post, the features hub, an advert, the newsletter — has to make the same
argument, and two copies of a positioning claim is how a product ends up
describing itself differently on two pages.

**The brief now asks for an argument in a fixed order:** answer the title with
the edge in the first 40 words, name the objection early and treat it as
reasonable, show what the alternative costs, use the proof as evidence rather
than as subject, close with one next action. The honesty rules are part of the
sell: no income claim of any kind, no invented figure, no fake urgency, and no
competitor the fact sheet has not already named.

**A contradiction I introduced and caught.** The first draft of the brief banned
every competitor mention — while `proof` for commission rates names published
storefront rates as fact. That left the writer stuck between "these are the only
specifics you may state" and "never name a competitor". The rule now permits a
rate the fact sheet already carries, while still forbidding characterising the
company behind it.

**Two defects in my own selling copy, found by the new tests rather than by
reading it back.** One USP named a desktop engine and another named a platform
store, both breaking the rule I had just written. A third assertion failed on the
word "returns" in "the unused part of the hold returns" — a refund described
correctly. That one was the test's fault, not the copy's: the pattern now targets
the income sense ("good returns", "return on investment") rather than the
vocabulary, because a test that punishes accurate copy gets the copy changed,
which is the wrong repair.

**`tools/seed-feature-blog.mjs` is new**, because the cron would reach the
twenty-first feature about forty days out and "sell every feature" is not a
forty-day job. It drives `/api/blog-agent` once per feature, in the order a
reader should meet the platform — what it does, then what it costs, then what
happens after publishing — with `--dry-run`, `--only <id>` and `--skip-existing`.
It writes nothing itself: every article still goes through the same USP brief and
the same 90/100 gate, and a draft the gate refuses is reported rather than
published thin.

**Verified:** 47 files, 1,943 assertions, green — up from 1,819. The new
assertions cover every feature having a complete USP, the income/urgency/
competitor rules over the whole USP corpus, the brief actually reading those
fields, the brief not contradicting the fact sheet, and the seeder's text parse
of `_features.ts` matching what the module exports.

**Not verified:** no article has been generated against the new brief. That needs
`ANTHROPIC_API_KEY` on the deployment, which this environment does not have. Run
`node tools/seed-feature-blog.mjs --dry-run` first, then `--only metered-pricing`
to read one before committing to all 21.

---

## THE CHARACTER LIBRARY IS COMPLETE — 2 Oct

Justin: *"I want to finish the remaining part of characters which I bought and
need to be in the GitHub for users to use."*

**The upload half was already done.** All 28 packs of `Characters and Animals`
are in the repository: 19 staged in `_incoming/characters-fbx/` and the rest in
`_incoming/characters/`, 642 files and 869 MB, with `check-incoming.mjs`
reporting every pack complete and nothing dropped by a `.gitignore`. The 18 that
vanished on 22 Aug are all in.

**A second loss was hiding at the other end of the pipe**, and it is the real
find of this pass. `Ultimate Monsters` ships 50 creatures split across `Big/`,
`Blob/` and `Flying/`, and ten names appear in two of those folders. A Big Alien
and a Blob Alien are different creatures, not variants of one. The ingest named
its output from the filename alone, so each pair wrote the same file and the
second overwrote the first. **The pack had been live for weeks holding 40 of its
50 models** — no error, no skip line, and 40 looks entirely plausible beside a
pack that ships 50. It was found by counting distinct basenames against files on
disk: 50 files, 40 distinct names, 40 installed.

Fixed in `tools/ingest-characters.mjs`: the first claimant keeps the plain name
and later collisions are qualified by the folder that distinguishes them, so the
ten arrived as `blob_alien`, `blob_orc`, `flying_demon` and so on. Re-running the
ingest is now byte-identical, which was verified rather than assumed.

One consequence worth recording honestly: the ten plain names now resolve to the
`Big/` variant rather than the `Blob/` one, because the rule changed from "last
writer wins" to "first claimant keeps the name". Nothing referenced which
creature those were — only `api/_gateway.ts`'s catalogue, which lists names, and
one `tests/t14` fixture that needs `orc` to exist, which it does.

**Library now: 2,601 models across 35 packs, 291 of them animated** (was 2,591
and 281). All 2,601 load in a real browser through `validate-models.mjs`, and all
ten recovered monsters carry clips. Every surface quoting those figures was
updated from the one place that owns them — `api/_features.ts` — and the failing
tests named all of them: the landing page, about, agent-fleet, library, and the
gateway's own LIBRARY 4 header.

**Three packs hold fewer models than they ship, on purpose**, each checked
individually so nobody "fixes" them later: Animated Mech Pack 8→4 (four mechs in
two finishes), Modular Character Outfits 24→4 (four complete outfits plus twenty
separate arms, legs and boots, and the runtime has no modular assembly), and
Universal Base Characters 18→2 (two full bodies plus hairstyles shipped twice for
two rigging modes; a standalone wig loaded as a character is a floating wig).

**Two dead tests found and made real.** `tests/t16` asserted the animated-model
claim by counting files in `kenney-characters` — eight blocky *static* figures —
and then checking that the string "8" appeared somewhere in the feature text. It
passed for weeks because `LIBRARY.animated` was 281 and "281" contains an 8. It
now compares `LIBRARY.animated` against the manifest's measured clip count.
Separately, `tests/t17`'s library checks resolved paths with
`path.resolve("frontend/...")`, which under the suite's workspace cwd pointed at
nothing; guarded by `existsSync`, they silently did nothing on every run. Both
now use `JOSHRIX_ROOT`.

**Verified:** 47 files, 1,804 assertions, all passing — up from 1,785, with the
new collision guard in `tests/t17`. The FBX path is no longer unproven: 159 real
`.fbx` files are in the repository and the 156 models in `packs/quaternius-fbx`
were produced from them.

**Cost:** 1.8 MB for the ten recovered models. `.git` is 381 MB.

---

## NO TIME LIMIT, NO ACU LIMIT — 18 Sep

Justin: *"every AI powered work must have no time limit and ACU limit, regardless
how long it can take and how much it will cost — the AI powered functions must
work until they produce the highly expected results."* And, separately:
*"users are charged x4 the provider cost, so that remains as it is."*

On 11 Sep I collapsed every forge timeout into one knob and reported that as
finished. It was not. A knob cannot remove a ceiling that belongs to someone
else: a Vercel function is killed at its `maxDuration`, and past that the socket
dies with the model still writing, so the creator sees "Code Agent unreachable"
and gets nothing at all. There were two ceilings, and both are now gone.

**The clock.** A forge is a durable job. `/api/forge-game` validates, scans the
concept, checks the wallet and returns a ticket in under a second.
`/api/forge-worker` claims the job, does as much as fits safely inside one
function invocation, writes its state to Postgres and returns; the next
invocation continues from there. A run therefore has no time limit — ten slices
or one, it is the same job. Closing the laptop stops nothing, because the work is
in the database rather than in a socket: a per-minute cron sweeps anything whose
creator walked away. `FORGE_MAX_SECONDS` still exists and still sits ten seconds
under the platform ceiling, but it now bounds **one slice**, not the run.

**No ACUs still means no AI, and that needed fixing.** Justin: *"sufficient ACUs
to be available, and no ACUs mean no AI powered functions and features."* Removing
the fixed hold removed something it had been quietly doing besides capping a run —
proving the wallet could pay BEFORE a provider was called. Without that, a wallet
holding the bare metered floor of 40 passed the start check, a provider wrote a
whole game, and the debit afterwards failed, because `debitWallet` is
all-or-nothing. The platform would have paid for AI the creator could not afford:
free AI arriving by accident, which the standing rule forbids however it happens.

Affordability is now checked per ATTEMPT, against what one attempt can cost at the
top of its output budget — **124 ACU for 2D and 162 for 3D**, derived from
`OUTPUT_BUDGET` rather than written down, so they move when the budgets move. That
is a fifth of the old holds and it caps nothing: a wallet that can afford attempt
eleven gets attempt eleven. Blueprint, Enhance and the Growth Engine already
refused on an empty wallet and were not touched.

The Studio no longer carries its own copy of that figure either. It arrives with
the wallet from `/api/wallet-init`, because the server decides what a forge costs
and the page only renders it.

**The ACU ceiling was the hold, and almost nobody would have called it a limit.**
There was a fixed reservation in front of every forge, 500 for 2D and 750 for 3D,
debited before generating. A run could never cost more than its hold, so a build
that needed a fourth attempt was refused a fourth attempt however close the third
came. That is the "stops midway" failure arriving as a billing decision. It had
already been raised twice for the same reason, which was the clue I missed both
times: a reservation taken before the work is priced is a guess, and a guess in
front of a paid operation is a limit whichever way it is wrong.

It is gone. Each attempt now debits its **own metered cost** as that attempt
finishes, and the run continues while the wallet can fund another. The only bound
left is the balance, which is the honest one.

**The rate did not change and must not.** A creator is charged 4× the provider's
own cost for the tokens that attempt really used — the same `acuChargeForUsage`
as before, asserted exactly in `tests/t45` so the multiplier cannot drift inside a
refactor. What changed is *when* and *how many times*, never the rate.

**"Until it produces the expected result" is a loop with a real judge.** The gates
were written out inline in the provider chain; they are now one `judgeBuild`
shared by the chain and the retry loop, because two copies of a quality bar drift
and the drift ships bad games. A refused attempt hands its exact reasons to the
next one as hard requirements — an identical retry is the same dice roll at the
same price. The loop ends on success, when the wallet runs out, or when three
consecutive attempts come no closer than the best so far.

That last condition is not a disguised limit and the difference matters: a run
that keeps improving is never stopped, however long it takes and however much it
costs. A run that has stopped improving is buying the same failure repeatedly. It
also protects the published promise — /refunds says "you never pay for a failed
forge", so every ACU a doomed run spends is the platform's own money.

**Money paths unchanged.** No new ledger table, no second charge path. The
accumulated metered total becomes the hold on the existing charge-on-accept row,
so publishing collects the true cost of the whole run and discarding hands it all
back exactly as before. A failed run refunds every ACU it spent, then takes the
flat engine charge only if the wallet can cover it — a creator whose run just
failed is never left owing.

**The blog agent got the same treatment**, because the instruction was about every
AI path. It used to rewrite once and then refuse at 422; it now rewrites while the
SEO score is improving, on the same stop-when-it-stops-improving rule.

**What the Studio shows now.** A run can take minutes, and a spinner with no
detail is indistinguishable from a hang. The progress line reports the real
attempt number and the exact reason the last attempt was refused, both read from
the job row, plus the fact that the run survives the tab being closed.

**Verified:** 47 test files, 1,784 assertions, all passing. `tests/t45` is new and
does not read source — it runs the state machine against an in-memory Postgres and
checks the rows afterwards, which is how the two money bugs below were caught.

**Three bugs I introduced and fixed in the same pass**, recorded because all three
were silent: crediting an attempt to the hold even when `debitWallet` had refused
it (which would refund a creator money they never paid), keeping the offline demo
build as "best" (which would have shipped something weaker than the engine build
and labelled it a bespoke AI game), and the affordability gap above, which was
found only because Justin restated the rule.

**Not verified, and it is the same gap as always:** there are no provider keys in
this environment, so no forge has been run against the new loop. Everything above
is tested logic, not a finished game. What would change that is one real run.

**One thing to check on the Vercel account:** the new sweep cron is `* * * * *`,
and sub-daily cron frequency needs a plan above Hobby. Three existing crons and
300-second functions say this account is already past that, but a schedule the
plan disallows fails the **deployment**, not the request.

---

## A FORGE MUST FINISH — 11 Sep

Justin: *"make forge run to have no time and ACU limit. It's better to cost more and
run longer and get a product, than stop midway and get frustrated."*

"Stopped midway" was two different failures wearing one name, and only one of them
was about time.

**Truncation, which is what was actually happening.** The model hits its output cap
and the file ends without a closing tag. Every gate rejects it, the engine build
ships instead, and the creator gets a generic game having paid for theirs. The
18 Aug probe recorded it plainly: `claude — truncated ("no closing </html>")` at
159 seconds. The output budgets were 18k/15k, sized back when a token was a cost
lever. It never was one here — an unfinished game is rejected, so those tokens are
spent AND nothing ships. Budgets are now **32k for 3D and 24k for 2D** on Claude
and Gemini. OpenAI stays at **16,000** because gpt-4o's hard cap is 16,384 and a
request above it is rejected outright, which would delete the provider from the
chain rather than stretch it.

**The drop.** The serverless function is killed at `maxDuration` while the model is
still writing: the creator sees "Code Agent unreachable" and gets nothing, which is
strictly worse than a short game. The only defence is to abort just before the
platform does — so the code's ceiling has to match `vercel.json`'s. It was three
separate hard-coded numbers, which is three chances to raise one and forget
another, and the one you forget silently becomes the real limit. There is now one
knob, `FORGE_MAX_SECONDS` (default 290, settable per environment), and the
generation deadline, the provider timeout and the whole-chain budget all derive
from it. `tests/t44` fails if any literal reappears or if the knob drifts within
10 seconds of `maxDuration`.

**The brief is no longer clipped at 6,000 characters.** `MAX_CONCEPT_CHARS` is
24,000. The guard that number came from was never really about length: a
16,743-character design document reached the build prompt verbatim and the model
returned a complete file with no canvas at all. What fixed that was the
*instruction* — build the playable core loop, not a document. So that instruction
is now attached to every brief over `DESIGN_DOC_CHARS` (6,000) whether or not it is
over the cap. Raising the cap past 16,743 would otherwise have quietly reinstated
the exact bug the guard was written for, with the test still green.

**Holds moved with the budgets: 500 for 2D, 750 for 3D** (were 150/250). A hold is
a reservation, not a price — charge-on-accept settles it to the metered actual and
returns the rest — but a hold below the settlement means the build cannot be
charged for. 32k output tokens meter to roughly 160 ACU at the worst case, and t1
enforces that a hold never exceeds 5× the worst settle. A tester wallet
(`TESTER_CEILING_ACU` 20,000) still affords 26 consecutive 3D forges.

Not verified in this environment: no provider keys are reachable here, so no forge
has actually been run against the new budgets. What is verified is that every
timeout derives from one number, the numbers are internally consistent, and the
whole suite is green (46 files, 1,718 assertions).

---

## THE STABILISATION PASS — 11 Sep

Justin supplied seven prompts for a **Firebase App Hosting + Next.js** project:
remove duplicate `next.config.js` / `.firebaserc`, align React and Next versions,
validate App Hosting, and so on. **This platform is neither.** There is no
Next.js, no React, no App Hosting, no `apphosting.yaml` and no `.firebaserc`.
It is Vercel serverless + static HTML + Neon Postgres, with Firebase used for
Authentication and one profile collection.

Following those prompts literally would have meant migrating the whole platform
to a different framework and host — weeks of work, and it would have broken the
working deployment. **The likely source of the confusion is `docs/DEPLOYMENT.md`,
which described exactly that architecture** — Firebase Functions, Firestore job
queues, "grow it into the Next.js app later" — and had been wrong for months.
It has been rewritten to describe what actually deploys. That correction is
probably the most valuable thing in this pass.

The prompts' *instinct* was right, though, and each one mapped onto real work.

### THERE WERE THREE BACKENDS (P1)

`api/` — 62 modules, the ledger, the paywall, the gateway, all 45 test files — is
the live one, and the only one `vercel.json` and the frontend ever reach
(`JOSHRIX_API_BASE = ''`, same origin). Beside it sat:

- **`functions/`** — a Firebase Cloud Functions codebase exposing nine routes
  `api/` already had, **including its own `/stripe-webhook` with no ledger behind
  it.** Deploying it would have stood up a second system able to take card
  payments and record nothing. It was buildable (its `package.json` copies
  `../shared` in at build time), which made it more dangerous, not less.
- **`backend/ai-gateway/`** — a third copy of the AI gateway, which
  `api/_gateway.ts` pointed at in a comment as though it were authoritative.

CLAUDE.md says "never add a second path to a model provider". There were three.
Both are removed; `firebase.json` came back **much smaller**, declaring Firestore
rules and nothing else. `tests/t42` (26) stops them returning and allows
`provider-selftest.ts` by name — it must reach each provider independently,
which the fallback chain cannot do, so it is a sanctioned exception rather than a
loosened rule.

The one duplication that is deliberate — `docs/` is not deployed, so
`frontend/specs/` holds the published copies — is now guarded by a hash check,
because byte-identical copies drift silently and a stale published spec is worse
than an unpublished one. It caught my own drift within the same hour.

### FIRESTORE RULES DID NOT EXIST (P5)

`frontend/assets/store.js` reads and writes `users/{uid}` from the browser on six
pages, and **this repository contained no Firestore rules at all.** Whatever
protects that data lived only in the Firebase console: unversioned, unreviewable,
absent from every code review. A database created in test mode defaults to
`allow read, write: if true`, and from outside the console "nobody checked" and
"every user's email, name and bio is world-readable" look identical.

`firestore.rules` now ships least-privilege rules — own document only, explicit
catch-all denial — and `tests/t43` (15) fails if they ever become permissive.

The good news from the audit: **the server never reads `accountType`**, so the
client-writable profile carries no privilege. `dashboard.html` redirects a
self-declared admin to `admin.html`, which then demands the real `MODERATION_KEY`
verified server-side. The risk was confidentiality, not escalation.

**Justin must run `firebase deploy --only firestore:rules`.** The file being
correct here does not make the live rules correct.

### DEPENDENCIES (P2)

- **`firebase@12.16.0` was a production dependency read by zero files.** The
  browser loads Firebase from Google's CDN at **12.9.0** — so it was both unused
  and a second version number to reconcile. Removed.
- **A HIGH-severity nodemailer advisory** (RFC 5322 comment mis-parsing → mail
  delivered to an attacker-controlled domain) in the dependency that sends every
  transactional email. Fixed at `^9.1.1`.
- `@types/nodemailer` moved out of `dependencies`.
- Clean install: **18 packages, 0 vulnerabilities.**

### THE BUILD (P3/P4)

**There was no root `tsconfig.json`,** and the test harness compiles with
`strict: false` because its job is to emit runnable JS. So nothing type-checked
`api/` before a deploy — errors would have surfaced on Vercel.

Running it found **zero errors**: the code was already strict-clean and simply
had nothing proving it. There is now a strict root config, `npm run typecheck`,
and the check runs inside `tools/run-tests.mjs`, so a type error fails the suite
instead of the deployment.

---

## SHARED GAME LINKS UNFURL AS THE GAME — 10 Sep

I closed the 6 Sep sharing work by saying game links "now unfurl properly". That
was an overstatement and Justin caught it: `play.html` had been given the
GENERIC site card, not the game's own. A link to someone's game still arrived
saying "Play a game forged on JOSHRIX Studio" with the house image — better than
naked text, and not what was claimed.

`/play/:id` rewrote straight to the static `frontend/play.html`, which sets
`document.title` in JavaScript and nothing else. **Unfurlers do not run
JavaScript.** So the strongest organic asset the platform has — a stranger
sharing a game — was the weakest card on the site.

**`api/play-html.ts`** now serves that route. It reads the real `play.html`,
splices the game's own card into the existing `seo-head` marker block, and
replaces the title and description. One shell, not two: duplicating the page
would have created a second copy to keep in sync, and `tests/t41` asserts the
markers still exist.

**The paywall is untouched, and that was the design constraint.**
`api/game-html.ts` remains the only thing that decides who receives a game's
bytes, and this route never calls it. `getGame()` defaults to `withHtml=false`,
so the query cannot return the game even by accident — `t41` proves it by making
the fake database record whether the `html` column was ever requested, and by
asserting a sentinel string never appears in any response.

**An unapproved game reveals nothing.** Pending and rejected games get the
generic card plus `noindex`: a creator's unreleased title is not public, and a
crawler must not index a URL whose game may never go live. A shared link only
ever exposes what `/api/arcade` already publishes to anyone.

**Every failure path is the old behaviour.** No shell, no database, a malformed
id — the page still serves and the game still plays. A card is worth having; it
is not worth a game being unplayable.

Also fixed while in there: `gameJsonLd` declared `price: "0"` for **every** game,
including priced ones — a structured-data claim contradicted by the checkout the
buyer then hits. It reflects `price_minor` now, and carries the play count as an
`InteractionCounter`.

`tests/t41-game-cards.js` (38).

---

## THE BLOG IS MEASURED NOW — 10 Sep

Justin asked for a blog that scores 90+ and is built to be found by search
engines and by answer engines. "SEO optimised" was asserted in the header of
`api/blog-html.ts` and measured nowhere, so the first move was to make the claim
a number.

### The score

`api/_seoscore.ts` scores a page out of 100 across five weighted groups: title
and meta (15), content depth (25), linking (20), structured data (20), sharing
(10) and technical/answer-engine (10). It runs in two places, from one
implementation so they can never disagree:

- **`scoreArticleDraft()` gates publication.** `blog-agent.ts` scores the draft,
  hands the shortfalls back to the writer for ONE rewrite, and **refuses to
  publish under 90**. It judges only what the writer controls, renormalised to
  100 — crediting the template would hand every draft the same free points and
  make the floor meaningless.
- **`scorePage()` judges the finished document.** `tests/t40` drives the REAL
  renderer against a stubbed database and scores the HTML that comes out.
  **Currently 100/100, grade A.**

What the score cannot do is promise a ranking, and it does not claim to. Position
depends on competition, domain authority, links from other sites and time. What
it measures is the controllable half.

### What was actually broken

- **Every blog share rendered as a grey box.** The card declared
  `summary_large_image` and supplied a **512x512 app icon**. A square image in a
  landscape card is the single most common way a share silently fails.
- **Every internal link pointed at the .html spelling**, which `cleanUrls`
  308-redirects — in the auto-linker table the whole interlinking strategy runs
  through.
- **The auto-linker could link inside a link it had just written**, producing
  `<a href="/blog/<a href="/ip-registry">remix</a>-economy">`: a nested anchor
  inside an attribute. It only appeared once the target list was broad enough for
  two rules to overlap on one sentence. Anchors are now frozen the moment they
  are inserted.
- **Post-to-post links almost never placed.** A sibling was linked only if the
  article quoted its whole headline verbatim. Widening it to a run of significant
  words did not work either — "browser game beats a download" has a stopword
  inside the run. Fuzzy-matching headlines against prose is the wrong tool, so
  there is now a **Related reading block ranked by keyword overlap, rendered
  inside `<article>`** where the links count as body content.
- The dead starfield canvas and the old palette tokens were still in the blog
  template.

### What was added

- **A per-post answer block.** The article's own opening paragraph is promoted
  into a marked block that `speakable` points at — the passage an answer engine
  lifts and cites. It does not invent one; a post that buries its answer still
  reads honestly, it just scores and cites worse.
- **A generated table of contents**, with a stable id on every `<h2>`/`<h3>`, so
  a page can be cited at a specific claim rather than only as a whole.
- **`BlogPosting` instead of bare `Article`**, a named author entity
  (`#editorial`) rather than the company, a real `dateModified`, and a 1200x630
  article image.
- **Visible breadcrumb, prev/next, byline, updated date.**
- **`/llms.txt`** (`api/llms.ts`, routed in `vercel.json`, announced in
  `robots.txt`) — a plain-text brief for answer engines: what the platform is,
  what is verifiably true, what it does NOT do, and which URL answers which
  question. **Every figure is generated** from `_features.ts`, `payments.ts` and
  the database at request time, so an engine cannot quote a stale number.
- 37 auto-link targets, up from 12, written to match how an article actually
  phrases a thing rather than the label the product uses. A representative post
  now carries **26 links in its body**.
- The writer's instructions state the scoring rules explicitly, because the agent
  is judged on them.

`tests/t40-blog-seo.js` (50) and the updated `tests/t12-seo.js` (50) cover it.

---

## THE PUBLIC-SURFACE AUDIT — 6 Sep

Every marketing page, its metadata, the sitemap, the press kit and the emails,
read against what the platform actually does.

### The whole site was unshareable

Of 32 pages, **exactly two carried a canonical URL and ZERO carried a single
Open Graph tag.** Every link pasted into WhatsApp, Discord, X, LinkedIn or Slack
unfurled as bare blue text — no title, no description, no image. The three
reference games had full cards; the entire marketing site had none.

index.html argues that JOSHRIX wins "the queue, the group chat, the fanbase
drop". The shared link IS the acquisition strategy, and it was the one surface
with no design on it at all.

- `tools/make-og-image.mjs` renders `assets/og-cover.png` (1200x630, 97KB) by
  composing the existing hero cast, so the card shows six real library models.
  PNG rather than WebP: X and LinkedIn still refuse WebP as an og:image.
- `tools/seo-head.mjs` writes canonical + og + twitter into all 33 pages between
  markers, so re-running replaces its own block instead of stacking a second.
- Canonicals are **extensionless**, matching what `cleanUrls` serves and what the
  games already declared. The two pages that DID have canonicals pointed at the
  `.html` spelling, which 308-redirects — they were naming the redirect as the
  real page. Both were replaced; two conflicting canonicals is worse than none.
- `play.html` and `doc.html` deliberately get NO canonical: one file serves many
  URLs (`/play/:id`, `doc.html?d=<SPEC>`) and a static canonical would declare
  every game, or every spec, to be the same page.
- `dashboard`, `profile`, `wallet`, `login` and `admin` are now `noindex,follow`.

`tests/t39-share-cards.js` (409) guards all of it, including that the image is
1200x630, absolute, PNG and under 900KB.

### Three public pages were missing from the sitemap

`growth`, `signup` and `studio`. `/growth` even carried its own canonical, so it
was meant to be indexed and was simply never listed. The sitemap also listed
every marketing URL in the `.html` spelling, so each entry redirected to the URL
we actually wanted indexed — crawl budget spent to arrive where it could have
started. Aligned to the canonical form.

### Copy that had stopped being true

- **`play3d.html`** told visitors *"Games created in the Studio today ship as
  polished 2D HTML5 builds"* and described 3D as something games "will be able to
  target as the REALISM-PIPELINE rolls out". The 3D lane shipped: `_engine3d.ts`,
  the hosted runtime, three reference games and a 2,591-model library. The page
  was actively underselling the flagship capability. Its `<title>` was also
  "Penalty King 3D" — a name this file records as invented data in the wallet
  incident — while its own h1 said "3D Engine". Corrected, and it is **orphaned**:
  no page links to it. Worth linking or deleting; it is a genuine working demo.
- **`studio.html`** was titled "JOSHRIX Forge Studio — Prototype" — the main
  product page calling itself a prototype in the browser tab and in search
  results — and its description promised publishing "to web, PWA, Android and
  iOS". The store lanes are a paid manual service, described honestly further
  down the same page; the meta turned them into a capability of the forge.
- **`dashboard.html`** advertised "forges, revenue, ACUs, games, and AI
  recommendations". The dashboard contains My Games.
- **The press kit** sent journalists to a GitHub blob **on this working branch**
  for the brand guidelines. That link dies the moment the branch is merged, and
  the same file is already deployed at `/branding/BRANDING.md`. Repointed, and
  the new social card added as a download.
- Nine meta descriptions were too short to fill a search result (login 26 chars,
  play 38, careers 45, showcase 51). Rewritten.

### Checked and found clean

Library numbers on every public page match `_features.ts` · no broken internal
links (all ten flagged were JS template concatenations) · © 2026 correct ·
`BRANDING.md` matches the shipped palette · the email catalogue carries no stale
claims, and `payout.paid` — "{{amount}} is on its way to you" — fires only when
an operator marks it paid, which is after the money has actually been sent.

### Still open: shared GAME links unfurl blank

`/play/:id` rewrites to `play.html`, which sets `document.title` in JavaScript
and nothing else. **Link unfurlers do not run JavaScript**, so every shared game
— the strongest organic asset the platform has — unfurls with no title and no
image. `play.html` now carries a generic JOSHRIX card, which is a strict
improvement over nothing, but a per-game card needs `/play/:id` served by a route
that renders og tags server-side. That path is `api/game-html.ts`, which is the
paywall, so it was not changed on my own judgement. It is the highest-value SEO
work left and it should be done deliberately.

---

## THE LAUNCH-READINESS DIVE — 6 Sep

Justin: *"why we still can't take the market by storm"*. Everything below was
traced in code, not inferred. What could be fixed from this environment was
fixed in the same pass; what needs his accounts is named as such.

### Fixed — 156 models the forge could not see

`packs/quaternius-fbx` — 156 models, 103 animated, and the library's ONLY sea
life (40), dinosaurs (6), and dock/fishing props — was ingested on 31 Aug,
written to `manifest.json`, deployed, and counted in the "2,591 models included"
the landing page advertises. **The build prompt never named it.** The Code Agent
can only write a path it has been given, so none of those models could appear in
any forged game. Nothing failed; no test went red; the library count stayed true.
Same shape as the eight packs that vanished into `.gitignore` in August — an
asset pipeline succeeding silently while the thing downstream never learns the
asset exists. `check-incoming.mjs` closed the upload end; this closes the
consumption end.

The pack breaks BOTH conventions the prompt teaches, so the entry says so twice:

- **Clip names are lowercase** here (`idle`, `walk`, `run`) where every other
  Quaternius pack uses `Idle`/`Walk`/`Death`. Following the general rule leaves
  the character frozen.
- **Every model is normalised to 1.85 units tall**, whatever it is — the FBX
  ingest applies `TARGET_HEIGHT = 1.85` to the Y extent, which is right for the
  characters it was written for and wrong for an avocado. A raw load makes fruit
  the size of a horse; `G.load(key, path, { height })` corrects it.

Both claims are asserted against the shipped files, not just written down: a
warning about a quirk that no longer exists is its own kind of lie.

**The LIBRARY 4 header was also stale in all three of its numbers** — it claimed
152 models in 9 packs with 150 animated; the manifest held 162 in 10 with 156,
and now 318 in 11 with 259. Wrong in the direction that undersells the library
to the model writing the game.

`tests/t38-prompt-library.js` (49) now fails if any pack on disk is missing from
the prompt, if any name the prompt lists does not resolve to a file, or if the
LIBRARY 3/4 headline counts drift from the manifest.

### Fixed — /api/health reported "live" off the wrong key

`mode` was `ANTHROPIC_API_KEY ? "live" : "demo"`. Anthropic is the **last**
provider in the chain, placed there on measured truncation. So a deployment
holding only `GEMINI_API_KEY` — the one provider the probe says returns a
complete full-size build — reported "demo" and looked broken, while one holding
only `ANTHROPIC_API_KEY` reported "live" and would fall through to the engine on
most runs. Health now reports `forge.leadProvider`, `forge.fallbacks` and
`forge.ready`, so a single-vendor deployment is visible as such.

### Fixed — .env.example was a wish list

Twenty variables no code reads (BitriPay, SendGrid, Twilio, Vertex, Skybox, a
JWT signing key), while **omitting `PAYOUT_SECRET`** — without which
`api/_secrets.ts` fails closed, `/api/payout-destination` refuses to save a
destination, and therefore **no creator can request a withdrawal at all**.
Provisioning from that file meant buying accounts the platform cannot use and
still shipping a wallet nobody could cash out. Rewritten as a contract: required
/ required-before-payouts / recommended / reporting-only / not-implemented.
`tests/t32-secrets.js` now fails if a declared name is read by nothing, or a name
the code reads is undocumented.

Worth keeping in view: `IMAGE_GEN_API_KEY`, `MESHY_API_KEY`, `TRIPO_API_KEY` and
`ELEVENLABS_API_KEY` are read in exactly one place — `providerStatus()` — and
reported as booleans on `/api/health`. **No code path calls any of those
services.** `docs/REALISM-PIPELINE.md` is a specification, not an implementation.

### Fixed — the wallet showed an ETA it could not keep

`/api/payout` returns a careful note: *"Reserved and queued for operator release.
Funds move once the payout rail is executed."* `wallet.html` dropped it and
rendered `✓ requested … ETA 1 day(s)`, which a creator reads as money on its way.
The note is now shown, and the ETA is labelled as the rail's time **after**
release. The rails themselves stay: the fee mathematics is real and Justin does
execute them — selling a manual service is honest, implying an automated one is
not.

### NOT fixable here — these need Justin's accounts

| Blocker | Why it matters | What it needs |
|---|---|---|
| **The loop has never closed once** | The forge has never produced a game Justin judged good, and until 2 Sep no 3D build could be published even if it had. Nobody has gone concept → game → published → sold → paid. This is the whole product. | One forge run. Check `/api/health` first: if `forge.leadProvider` is not `gemini`, set `GEMINI_API_KEY`. |
| **Money cannot leave the building** | `/api/payout` queues; an operator moves money by hand and marks it paid. No Stripe Connect, no BitriPay integration despite the name appearing in customer copy. Caps the platform at the number of creators Justin can personally pay. | Stripe Connect onboarding (and a mobile-money aggregator if the Africa promise is to be real). Both need building, not just a key. |
| **No tax collection** | Zero `automatic_tax` / `tax_behavior` on any Stripe session. Digital goods to UK/EU consumers carry VAT obligations; the EU has no threshold for non-established sellers. | Stripe Tax is a config change plus registration. Get an accountant's read before volume. |
| **No error monitoring** | No Sentry, no Datadog. A forge that fails for a paying creator at 2am surfaces when they email. `/api/forge-log` is pull, not push. | A monitoring account. Free tier is ample at this volume. |
| **Route 3 of the business model** | Publish to the creator's own Play/App Store — specified in `PLATFORM.md`, sold by hand via `/api/distribution`, not built. | Real work, but nothing in the architecture blocks it. |

**Corrected while here:** the P0 section below said `wallet.html` still sends a
hardcoded `destinationRef: 'tok_demo_dest_2941'`. That was fixed —
`api/payout-destination.ts` owns tokenised destinations and `/api/payout` reads
the saved one. The entry was stale.

---

## P1 — NO 3D GAME COULD EVER BE PUBLISHED. Closed 2 Sep.

The arcade has been empty since launch, and Featured Worlds on the landing page
renders "No public worlds yet". The cause was not a lack of creators.

`POST /api/games` gated on `html.includes("<canvas")`. A build on the hosted
JOSHRIX3D runtime contains no literal `<canvas>` anywhere — the runtime creates
the element from JavaScript, which is the point of a hosted runtime. So every 3D
game, the platform's flagship output and the thing the whole landing page
advertises, was refused at publish with "`html` must be a complete forged game
(doctype + canvas)" — a message that reads as though the creator's game is
malformed.

`api/_gateway.ts` already knew this. `looksPlayable()` exists, and carries the
comment "3D builds create their canvas from JavaScript and used to be silently
rejected here". `api/forge-game.ts` was moved onto it; the publish endpoint was
not, so the two halves of one pipeline disagreed about what a game is.

**Fixed:** `api/games.ts` uses `looksPlayable()`. The gate widened to fit 3D
rather than disappearing — a prose document, a bare fragment, and a page that
loads the runtime without booting it are all still refused.

**A second bug behind it.** Even with an approved game in the database, the
Featured Worlds cards would not have appeared: they are created with class
`reveal`, and the IntersectionObserver that turns `.reveal` into `.in` runs once
at load, before the `/api/arcade` fetch resolves. Cards created afterwards were
never observed and stayed at `opacity:0`. Invisible until there were games to
make it visible.

**Verified end to end by `tests/t37-publish-3d.js`** — real handlers, real engine
output, forge → publish → moderate → arcade, 19 assertions. It drives the actual
`buildPlayable3dGame()` output rather than a fixture, because a hand-written
fixture would have contained a `<canvas>` and agreed with the bug.

**Still outstanding: the arcade is still empty.** The pipeline works; nobody has
run ten forges through it. `tools/seed-arcade.mjs` does exactly that against a
live deployment — ten launch-title concepts in five languages, forged, published
and approved through the real endpoints, with a preflight that refuses to start
if no provider key is live. It needs `ANTHROPIC_API_KEY` in Vercel, a funded
(tester-designated) wallet, and `MODERATION_KEY`. None of those exist in a dev
container, so this environment cannot run it.

---

## P0 — ANYONE COULD TAKE ANY ACCOUNT WITH AN EMAIL ADDRESS. Closed 28 Aug.

Found during the launch audit, while mapping a lesser finding. It was live.

```
POST /api/wallet-init  {"email":"victim@example.com"}
→ {"walletId":"w-…","balance":9000,"category":"purchased","plan":"studio"}
```

No password, no token, no proof of ownership. `wallet-init` looked the address up
and **handed back the walletId** — which was the bearer secret for the entire
account. Three things made it worse than it reads:

- The human-verification check sat *below* that lookup. It only ever guarded
  creating a NEW wallet, so the takeover path never reached it.
- `normalizeEmail` collapses `+tags` and gmail dots, so it *widened* the match.
- `POST /api/payout` takes the wallet to debit **and the destination to pay**
  from the same body. Knowing an email address was enough to send a creator's
  earnings to your own account.

**The fix: a Firebase ID token is now the credential; walletId is a database key
that proves nothing.** The frontend had exposed `jxAuth.idToken()` since it was
written — `grep -rln firebase api/` returned nothing, so the backend simply never
asked. `api/_auth.ts` verifies the token against Google's certs with `node:crypto`
(no new dependency: firebase-admin would pull a large tree into every function to
do the same four checks).

Wallets bind to the Firebase **uid**, not the email — an address can be
reassigned, a uid cannot. The migration runs itself: a legacy wallet binds on its
owner's first verified sign-in, and once bound a second account cannot claim it.

| Where | Now |
|---|---|
| `wallet-init` email → wallet | Requires a verified token. Unauthenticated → **401**, logged as `wallet_claim_unverified` |
| `wallet-init` delete | Bound wallets need their owner |
| `payout` | Token required, and the wallet's owner must match the caller |
| anonymous wallet creation | **Unchanged** — the signed-out funnel still works |

**What this deliberately breaks.** Reaching an existing wallet now requires
signing in. If Firebase is down or a user cannot sign in, they cannot reach their
wallet on a new device. That is the trade Justin approved (option A): the hole
shuts immediately, at the cost of a page refresh for anyone on a stale cached
page. There is no email fallback, because the email fallback *was* the hole.

`tests/t33-auth.js` (40) drives the real endpoint with nothing but the victim's
address and asserts the refusal — verified red against the old code, where it
returned the wallet. It also covers `alg:none`, tampered signatures, a token from
another Firebase project, expiry, and future-dated tokens. `tests/_authstub.js`
mints tokens with a local RSA key so the signature check is real.

**Still open from this finding:** `?w=<walletId>` remains in preview URLs
(`api/games.ts`) and in `game-html` / `forge-result` / `growth-analytics`. It is
no longer a credential for the *account*, but it still grants access to a game,
so it should move to the token too. ~~Also: `wallet.html`'s payout button sends a hardcoded
`destinationRef: 'tok_demo_dest_2941'`~~ — **fixed.** `api/payout-destination.ts`
stores tokenised destinations encrypted under `PAYOUT_SECRET` and `/api/payout`
reads the saved one; a raw ref from the request body is no longer accepted. The
operator queue at `/admin` is still the only thing that moves money, because
there is no payout rail integration at all.

---

## THE MONEY LEAKS — audited and closed, 25 Aug

Justin: *"cancel all possible gaps, leaks, scenario, frauds, loopholes and everything else
that will cause a loss."* Twelve were found. All twelve were live. Each now has a test that
fails against the old code — verified by reverting the fix and watching the test go red.

| # | The exploit | Where it was | Closed by |
|---|---|---|---|
| 1 | **Every paid game played free** at its public URL | `game-html.ts` served html for any approved game; `hasEntitlement()` existed and was called by nothing | entitlement gate on the play route |
| 2 | **Forge → refund → publish = free game**, repeatable | `games.ts` saved first and settled "best-effort" after; `/api/forge-refund` is client-asserted | settle BEFORE save; a refunded build is re-collected or the publish is refused |
| 3 | **One month of Studio bought 15% forever** | `seller_plan` frozen on the games row at listing time, read at settlement | commission read from the plan held at the moment of sale |
| 4 | **Getting the plan wrong was cheaper than getting it right** | `?? "creator_pro"` (20%) in three files, under Creator's 25% | fallback is the dearest rate, derived from `PLANS` |
| 5 | **A lapsed subscription never ended** | only `customer.subscription.deleted` handled; Stripe's "mark unpaid" dunning never deletes | `customer.subscription.updated` withdraws the plan |
| 6 | **A refund left both sides paid** — buyer kept the game, seller kept the money | `charge.refunded` clawed back ACUs only | entitlements carry the payment intent; both sides reverse |
| 7 | **Same-day cash-out on a stolen card** | nothing blocked self-purchase; earnings were withdrawable instantly | self-purchase refused; earnings clear for `EARNINGS_CLEARING_DAYS` |
| 8 | **Unapproved builds previewed for strangers** | `!game.creator_wallet \|\|` in the preview check | ownership or moderation, no third case |
| 9 | **Free unlimited AI whenever the database blinked** | `if (sql) { ...debit... }` in all four paid endpoints | `ledgerRequired()` — paid AI fails closed |
| 10 | **A 100%-off coupon or a free trial granted full ACUs** | grants keyed to session metadata, not to the money | `grantCheck()` refuses a £0 settlement, honours real discounts |
| 11 | **A plan changed in Stripe kept renewing at the old tier's ACUs** | subscription metadata is stamped at creation, never updated | the invoice amount identifies the plan; drift corrects the wallet |
| 12 | **Paid withdrawals stayed `reserved` forever** | marking a payout paid updated only the request row | `settleReservation()` |

**On the loophole Justin raised himself** — *"what if someone stops renewing and only tops
up instead?"* That was #3, and it was real. It is now the reverse: the ACU price is the same
either way (top-up is in fact **5× cheaper per ACU** than a plan), so the *only* thing a
subscription buys is the commission rate — and that now stops the moment they stop paying.
Cancelling costs them 25% instead of 15%. There is no longer an arbitrage.

**Residual risk, accepted deliberately — Justin, 25 Aug: "keep both as they are."**
`EARNINGS_CLEARING_DAYS` is **14**. UK card disputes can be raised up to 120 days out, so a
patient fraudster can still outrun it; what 14 days stops is the same-day cash-out, which is
the version that gets automated. Holding creator money for four months to catch the slow tail
would cost more in creator trust than the tail is likely to cost in fraud. This is a judged
trade-off, not an oversight. It is one constant, read in one place, if real dispute data ever
says otherwise.

**Free play: settled, and not a leak.** An unpriced game still plays for anyone; a priced one
requires an entitlement. The creator chooses by pricing it or not. An unpriced play spends no
provider money — the forge was already paid for — so this is a funnel decision, and Justin
made it. Full reasoning in the next section.

`tests/t29-leaks.js` (61) covers the ledger primitives, `tests/t30-paywall.js` (34) drives
the real handlers. Suite: **32 files, 845 assertions, green.**

---

## NOTHING IS FREE — Justin, 22 Aug

> No one can build, create, sell or play for free, on any platform.

This EXTENDS the standing "no free AI" rule to **playing**. It is coherent with the model
below: if creators sell games in the marketplace, an arcade that gives the same games away
is competing with the creators it is meant to pay. GO-TO-MARKET §2.2 already named the
same failure in the creation lane — "the free tier destroys the paid tier".

**One outright falsehood, fixed 22 Aug.** `index.html` told every visitor "Forge yours —
the first one is free". A public signup gets **zero ACUs**; a 2D forge holds 150 and a 3D
forge holds 250. Anyone who clicked it was refused. It now reads "creation starts from a
£5 ACU pack", which is what `pricing.html` already said and what the code actually does.

**What still contradicts the rule, and is NOT yet changed** — because paywalling play is
outward-facing, hard to reverse, and Justin's call, not mine:

| Where | What it says or does |
|---|---|
| `shared/payments.ts` | `explorer` plan, £0/month, "browse & play only" |
| `arcade.html` | "playable instantly, **free**, no account, no download" |
| `index.html` | "Play One Now — **No Account**" · "no payment — it runs in this page" |
| `pricing.html` | "JOSHRIX Arcade · **Free**" |
| `play.html` / `/play/:id` | **partly closed 25 Aug** — a *priced* game now requires an entitlement; an *unpriced* one still plays for anyone |

**DECIDED — Justin, 25 Aug: "keep both as they are."** The question was put to him with the
leak audit, alongside the clearing window. His answer settles it:

> **A game the creator has PRICED requires an entitlement. A game with no price plays for
> anyone.** The creator decides which, by pricing it or not.

This is the second option below, generalised — the shop window is not a hand-picked list of
demos, it is every game its creator chose to leave open. It costs the platform nothing:
the forge was already paid for, so an unpriced play spends no provider money. It keeps the
GO-TO-MARKET press story ("a stranger plays a Nairobi student's game from a link"), keeps
`/api/seo` and the sitemap pointing at pages that actually play, and it protects creator
earnings, because the games that earn are exactly the games that are gated.

**So the arcade copy in the table above is now accurate, not a contradiction** — an arcade
of unpriced games IS free, and says so honestly. Do not "fix" it. The rule at the top of
this section governs *building, creating and selling*, and for *playing* it governs the
priced catalogue. That distinction is Justin's, made here, and is not to be re-derived.

The alternative he rejected, recorded so it is not re-proposed: **nothing free at all** —
every game requiring an account with credit. Cleanest read of the 22 Aug rule as literally
worded, and rejected because it closes the shop window the whole funnel depends on.

---

## THE BUSINESS MODEL — Justin's words, 22 Aug. Do not restate it any other way.

> Customers create games and sell them in our marketplace. It can be in our place,
> or on the user's own Android and iOS developer account.

Three distribution routes, and the third is **not built**:

| Route | State |
|---|---|
| Sell on the JOSHRIX marketplace | **Built** — `/api/listing`, `/api/checkout`, `/api/payout`, commission 7.5–25% by plan |
| Play free on the arcade / by link | **Built** |
| **Publish to the creator's OWN Play Store / App Store developer account** | **SPECIFIED, NOT BUILT** |

The third route is written into the specs already — `PLATFORM.md` §127 promises "generate an
Android package, prepare an iOS project", and `DATA-MODEL.md` carries
`target: "web" | "android" | "ios" | "desktop" | "source"` — but **nothing in `api/`
implements any of it.** Treat the specs as intent, not as a description of the code.

**Four false present-tense claims removed 22 Aug.** `arcade.html`, `pricing.html` and
`studio.html` all told visitors the Arcade shelf "ships inside the JOSHRIX Arcade apps on
Google Play and the App Store". There is no app project anywhere in this repo — no
Capacitor config, no TWA, no Xcode project, nothing in `api/` — so those apps do not
exist. `index.html` separately promised "single-click CDN deployment to every target
marketplace — Steam, app stores". All four now describe what actually happens: install to
the home screen, no store download. **If those store apps DO exist outside this repo, say
so and the lines go back** — they were removed on the evidence in the repository.

The three priced store lanes in `/studio` are NOT in that category and were left alone:
`/api/distribution` records a real request with status `queued`, takes no money, and the
copy describes a service fulfilled by hand. Selling a manual service is honest; claiming
an app exists is not.

Technically it is a wrapper job, not a rewrite: the games are self-contained HTML, so
Android is a Trusted Web Activity or a Capacitor shell, and iOS is a WKWebView project the
creator opens in Xcode under their own Apple account. It is real work — signing, icons,
store metadata, age ratings — but nothing about the current architecture blocks it.

**I described the product as "browser games, one HTML file" on 22 Aug and Justin corrected
me. That framing was mine, not his, and it made a distribution route sound like a ceiling.
The format is the advantage — no install for the player — and it does not preclude a
creator shipping the same game to their own store account.**

---

## The deploy was about to ship 736MB of dead weight — fixed 22 Aug

`vercel.json` sets `outputDirectory: "frontend"` and there was no `.vercelignore`,
so **every byte under `frontend/` was uploaded and served** — including
`frontend/assets/models3d/_incoming/`, the 736MB of raw `.gltf + .bin + png` the
suppliers ship, which the ingest had already packed losslessly into the `.glb`
files under `packs/`. No player ever fetches a byte of it. The deploy was **983MB,
of which 748MB was waste**; it is now ~235MB.

This was not cosmetic. A deploy that size is slow at best and refused at worst, and
a refused deploy means the model library silently never reaches the site: every game
the forge builds 404s on its characters and the creator is **charged for a build
that cannot run.** It appeared the moment the 22 Aug upload landed and would have
hit the first forge run after it.

The uploads stay in git — they are the source a re-ingest runs from and cannot be
re-downloaded from this environment (kenney.nl and quaternius.com are both blocked
by proxy policy) — so ignoring them at deploy time is the fix, not deleting them.

---

## What is actually in the asset library — settle this, stop re-deriving it

Both suppliers Justin paid for are **in the repo and shipping**. This section exists
because I got it wrong in conversation and cost him a round trip.

| Supplier | 3D | 2D sprites | Audio |
|---|---|---|---|
| **Kenney** | 22 kits, **2,119 models** — in since before this session | 6 packs, **2,553 sprites** — in | none |
| **Quaternius** | 9 packs, **152 rigged models**, 150 animated — landed 22 Aug | — | none |

**Corrected 31 Aug: this was wrong.** "Nothing further needs uploading" assumed
the 22 Aug upload was complete. It was not — 18 of the 28 Quaternius character
packs never made it (see the character-library section below), so the Quaternius
row above counts 9 packs out of a possible 27. Those 18 are the outstanding
upload. Kenney's static and sprite packs, and audio, remain settled.

---

## The runtime had no sound engine — closed 22 Aug, no assets needed

The entire audio surface was `G.beep(freq, dur, type, gain)`: one oscillator with a
decay. Meanwhile the build prompt asked every game for "procedural WebAudio sound
design: distinct SFX per event + ambient bed", so each build reinvented percussion
from scratch and mostly shipped thin or silent.

`G.sfx(name, { gain, pitch })` is now a **twenty-sound library** — click step pickup
coin powerup jump land thud hit hurt shoot laser explode spark whoosh splash door
alarm win lose — and `G.ambience(kind)` is **seven looping beds** (wind rain sea
forest night city hum). All of it is synthesis: one second of noise buffer through
filter envelopes, plus oscillators with pitch glides. **No files, no download, no
new dependency, nothing added to page weight.**

`gain` and `pitch` mean one preset covers a light hit and a heavy one, so twenty
names cover far more than twenty sounds. An unknown name falls back to `click`
rather than going silent, because a silent game reads as broken.

**This is additive API, NOT a fourth v1 exception.** No already-published game can
call a method that did not exist when it shipped, so none of them can change. That
is the line: additive is always safe on a pinned file, changed behaviour is not.

Wired all the way through, so it is not another complete thing with nothing calling
it: the runtime API list, the worked example (which now reads `g.sfx("coin")` and
`g.sfx("hurt")`), the 3D requirements — which now forbid hand-rolling an
AudioContext — and **the engine floor, which rejects a build where nothing the
player does makes a sound.**

`tests/t27-sound.mjs` (19 assertions) wraps every AudioContext factory before the
runtime boots and asserts on the graph that actually gets built — because every node
here is inside a try/catch by design, so a totally broken synth would return `this`
from every call and look healthy. It checks all twenty sounds start a source, that
impacts are noise-based and fanfares are pitched, that the bed loops and a second bed
replaces rather than stacks, and that mute silences a loop already playing.

**`G.say()` already covers voice** — real speech synthesis, defaulting to the page's
own language, so a game written in French speaks French unprompted. There was never a
voice pack to buy.

## The character library — landed 22 Aug

Justin uploaded the Quaternius character bundle he bought. Twenty packs arrived;
ten shipped glTF and were ingested, ten were 2017–2019 FBX/Blend-only and were
dropped by the `_incoming/` filter. **152 rigged models, 150 of them carrying full
skeletal clip sets**, in nine packs. The library is now 2,435 models / 34 packs,
and the count of animated models went from 22 to 178.

### Correction, 31 Aug — it was 28 packs, not 20

Photographs of the source drive show **28** folders in `Characters and Animals`.
Twenty reached git. **Eight never appeared at all**: every file in them matched
the `.gitignore`, and git cannot record a folder with no surviving files, so
they vanished with no error and nothing in `git status` to see. Combined with
the ten that arrived as a bare `Preview.png`, **18 of 28 packs are missing** and
it took nine days to notice, because nothing was checking.

Three things changed so this cannot recur:

- **`tools/check-incoming.mjs`** — asks `git check-ignore` itself, then prints
  one line per pack: files kept, files discarded, and whether what survives is a
  playable model or an orphaned preview. Exits non-zero if any pack would land
  unplayable, so it can gate a commit.
- **`_incoming/characters-fbx/` now keeps every model format**, not FBX alone.
  Guessing a pack's format wrong cost eight packs; uploading a duplicate costs
  some history. The ingest prefers glTF and skips the FBX beside it.
- **`resolveAsset()` in `tools/_assets.mjs`**, shared by the ingest and the
  checker so neither can drift. It found a defect in a pack that has looked
  complete since 22 Aug: `Universal Base Characters` has `.gltf` files asking
  for `T_Eye_Normal_png.png` while the pack ships `T_Eye_Normal.png` — the
  exporter appended `_png` to some names and not others, so 18 characters were
  404ing their eye and hair normals at play time. A texture that genuinely
  cannot be found now has its material slot detached rather than exported as a
  dangling `uri`.

### Landed 31 Aug — 17 of the 18, and the FBX path proven on real files

Justin pushed them (`12aba4ff`): **193 files, 94 MB, 152 models, every pack
complete** by `check-incoming`. Only `Farm Animals Animated - Jun 2018` did not
move — its folder name on disk differs from the one in the runbook, so the
`move` found nothing. It is still in `_incoming/characters/`.

`tools/ingest-characters.mjs` then ran its **FBX path on real files for the
first time** — the branch that could not be tested because the filter excluding
FBX was the reason no FBX had ever reached the repository. It found three real
defects, all now fixed:

- **Five animals were lost to `window is not defined`.** FBXLoader reads
  `window.innerWidth` to compute a camera's aspect ratio, and every FBX in the
  2016 Animals Pack ships a camera. `tools/gltf-export-polyfill.mjs` now
  supplies a minimal `window`; Chick, Fish, Red Fox, Whale and bird converted.
  147 → 152.
- **Clip names carried the rig's name.** Blender writes `Armature|Sitting`,
  Quaternius' zombie writes `Zombie|ZombieBite`. A game asks for a clip by
  name, so every one of those animations was unreachable. `clipName()` strips
  the prefix, and the vocabulary gained swim, fly, crawl, sit and pickup —
  clips these packs actually contain and had no name for.
- **Clips collided.** `animated_woman` arrived as
  `idle,jump,die,run,walk,idle,jump,…`; the loader returns whichever it saw
  first and the other is unreachable weight. `dedupeClips()` keeps the longest
  per name — the authored animation rather than a transition stub. That file is
  now `idle,jump,die,run,walk,sit,pickup,attack` and 180 KB smaller.

### Then: looking at them, which found four more

`validate-models.mjs` passed all 2,591 — and it was still wrong, because
**"loads" and "looks right" are different claims.** `tools/contact-sheet.mjs`
(new) renders a pack to a single labelled image on a mid-grey ground, and the
first sheet showed characters that had validated perfectly rendering as white
and black silhouettes.

- **Every one of the 159 lost its texture.** The lookup required the image to
  sit under the model's OWN folder, but Quaternius puts models in `<pack>/FBX/`
  and textures in `<pack>/Blends/`. It matched nothing, ever. The search now
  climbs to the pack — and stops there: climbing to the drop folder handed the
  Alien another pack's skin, and one level from `Old/` would put a fish texture
  on a cat.
- **Materials were rebuilt flat white**, discarding the only colour most of
  these models have. The robot, the men and the women carry no texture and no
  vertex colours, just a material colour each, and all exported as white ghosts.
- **`emissive` was dropped.** Quaternius exports these packs with emissive set
  equal to diffuse, so the fish, dragon and hairstyles rendered at half the
  light the artist saw.
- **A tie was stretched over a whole man.** `Animated Men Characters` ships one
  usable PNG — `Tie.png` — and "the pack's only image" was enough to make it a
  full-body skin. A texture must now be named for the model or name itself as a
  whole-body map.

Final: **2,591 models / 35 packs, 2,591 loaded 0 failed, animated 178 → 281.**
Ten models from the superseded 2016–17 `Old` packs are genuinely white in the
source FBX — white materials, no UVs, no vertex colours — so there is no colour
to recover.

15 new assertions in t17. The FBX branch is no longer "written but unproven".

Three things had to be fixed before any of it was usable, and each one would have
shipped silently:

**1. Two packs were 812MB.** Quaternius' "Standard" tier ships 4096px PNG normal
and ORM maps — one fantasy outfit was a **39MB GLB**, and 24 of them came to 738MB,
more than the rest of the library combined. `tools/shrink-textures.mjs` now
re-encodes embedded textures through Chromium's own canvas (no new dependency —
the browser was already installed for the validator), capping at 1024px and
converting to JPEG unless the alpha channel carries information. **738MB → 23MB
and 73MB → 6MB, every model still loading with skeleton and textures intact.**
It is idempotent, so it can be re-run over a pack safely.

**2. Forty modular fragments were about to enter the catalogue.** Those two packs
are modular: separate GLBs for arms, legs, boots, hair, pauldrons. The runtime has
no bone-attachment API, so a game asking for `male_ranger_legs` renders a pair of
floating trousers. Only the six assembled bodies were kept; the parts stay in
`_incoming/` and come back with a re-ingest if the runtime ever grows attachment.

**3. Forty-eight of the fifty-two main characters had black skin.** Quaternius'
Nov 2019 glTF export writes the `Skin` material as baseColorFactor
`0.013410447165369987` on all three channels — sRGB `#1F1F1F`. The exact same
constant in 48 files, while the four that differ are the goblins and zombies whose
green and grey skins came through correctly: an export fault, not art direction.
Faces and hands rendered black. `tools/ingest-characters.mjs` now repairs it on
the way in, using the skin tone the same artist ships in the 2022 Modular Men and
Modular Women packs — byte-identical across both, so the repaired 2019 cast
matches the rest of the library exactly. Verified by re-render in real Chromium.

**A fix that was investigated and deliberately NOT made.** The runtime never sets
`renderer.outputEncoding = sRGBEncoding`, so three r147 renders the whole platform
in linear space — textbook-wrong. Setting it was tested against Midnight Post:
the night delivery game came out looking like an overcast afternoon. The runtime's
sky gradients, fog and light intensities were all authored against its own
pipeline, so the "correct" change washes out every published game. **The pipeline
is internally consistent and stays as it is.** If it is ever revisited it belongs
in `joshrix3d-2.js` with the palettes re-tuned together, not as a one-line edit.

The forge catalogue in `_gateway.ts` now carries LIBRARY 4 with every pack's exact
filenames, measured heights and **exact clip names** — the Quaternius vocabulary is
`Idle`/`Walk`/`Run`, capitalised, not the `lib/` lowercase vocabulary, and asking
for a clip that does not exist leaves the character frozen. The old closing line
"CHARACTERS ARE SCARCE" is gone; it was the sentence steering every build away from
using people at all.

Nothing further is owed from Justin's side. Kenney's 3D kits and sprite packs were
already in the repo, and the audio gap was closed in code — see the two sections at
the top of this file.

---

## Go-to-market

`GO-TO-MARKET.md` is the launch plan: **Nairobi**, 18 Aug – 15 Nov 2026, £2,650 lean /
£6,100 with an agency. It is gated on the forge working — items 1 and 2 below.

## The 2D lane had no quality gate at all — fixed 20 Aug

Tracing "what happens if a user makes a 2D game" found that **every quality gate
in the gateway lived inside `if (is3d)`**. A 2D build faced the security scan and
then `looksPlayable()`, which returns true if the string `<canvas` appears
anywhere in the file. A 2,000-byte stub passed and shipped.

**A correction that matters.** The `/api/forge-selftest` numbers of 18 Aug —
gemini 35,973 bytes ok, openai 8,411 ok, claude truncated — were measured with
`GAME_SYSTEM`, the **2D** prompt, at 2D budgets. I used them to diagnose and
reorder the **3D** chain. The conclusion may still hold for 3D, but it was never
measured there; the lane those numbers actually describe is 2D, and 2D was left
leading with openai, the provider that returned a third of a game.

Now: `MIN_2D_BYTES = 12_000` (openai's measured 8,411 is ~250 lines against the
prompt's own 650-line minimum; gemini's complete build was three times the floor),
a `FLOOR_2D` of four things `GAME_SYSTEM` states outright — a render loop, a 2D
context, a path a finger can take, and sound — and one provider order for both
lanes, gemini first. Short builds are demoted to fallback, not discarded, so a
creator still gets the best of a bad run. 26 assertions in `tests/t14`.

**2D still has no runtime.** The model writes the loop, input, collision, HUD and
state machine from scratch every time — exactly the condition 3D was in before
9 Aug, which is when 3D output started being usable. The floor stops the worst
builds shipping; it does not make good ones. The 2D runtime port is the fix and
it is still open.

## A third reference game, and the first automated proof one is playable — 20 Aug

**`/games/midnight-post`** — drive the night post van through a sleeping village,
reach each lit doorstep before dawn, stay off the parked cars. Dispatch speaks the
address, so it also answers "some games need to talk". Built on the runtime: the
game file supplies the concept and nothing else.

It leads with a **vehicle rather than a character on purpose.** The character
library is ten blocky humans; a game whose hero is the weakest asset in the
library looks like the library. The cars and buildings are the best-looking things
we have, and a van never has to animate.

**`tests/t26-midnight-post.mjs` plays it.** Not "the file loads" — it presses
Start, holds the throttle, steers, drives all eight drops, and reads the parcel
count off the HUD. 21 assertions. This is the first thing on the platform that
can distinguish a game from an 8,411-byte stub without a human looking at it.

Writing that test found four real defects nothing else would have:

| Found by playing it | What it was |
|---|---|
| The van drove off on its own at the start | The pointer target was seeded with a sentinel, so frame one looked like a fresh touch |
| The van "barely moved" | Parked cars could spawn on top of it — a collision loop charging 6s every 1.2s that no input escapes |
| A crash could re-trigger forever | Nothing pushed the van clear of the car it hit |
| The world ended at a visible edge | The runtime's ground is a disc of radius `arena` but fog starts at `arena * 1.4`, so the rim always meets the sky unfogged. **Every game on this runtime has this.** Fixed here with a skirt the game lays itself, rather than changing a pinned v1 under already-published games |

Measured, not guessed: 349 meshes against WonderVerse's 193 and Dino Island's 262,
which is why the scenery is thin and concentrated at the rim. Frame rate in this
environment is 2.7fps at 1280x800 and 9.7fps at 640x400 for the *same scene* — it
is a software rasteriser with no GPU, so those numbers say nothing about a phone
and are not quoted as if they do.

Also closed while wiring it up: **WonderVerse was never in the sitemap and never on
the arcade shelf.** It shipped, the newsletter linked it, and search engines were
never told it existed. The arcade had one hardcoded card. `t12-seo` now fails if any
game in `frontend/games/` is missing from the sitemap, the newsletter or the arcade.

## The 20-day audit — 19 Aug

Seventy-seven commits reviewed against the code that actually shipped. What it
found was not half-written features; it was **finished work with nothing calling
it**, which is worse, because a test suite can pass over it forever.

**The marketplace was a dead limb.** `/api/checkout` was complete — Stripe
session, server-authoritative price, splits, webhook entitlement, creator
earnings credited, 11 passing assertions — and **no page called it**.
`setListingPrice()` sat in the ledger with **zero callers**, so no game ever had
a price, so checkout answered *"This world has no valid sale price set by its
creator"* for every game on the platform. `studio.html` told creators "You set
the price" next to a disabled button. Now: `POST /api/listing` sets or clears a
price (ownership enforced in the same UPDATE that performs it, commission read
from the wallet and never from the request), a **Price** column on the dashboard
quotes the split before saving, and `/marketplace` has a For Sale grid with a
Buy button. 39 server assertions + 19 in a real browser, including the negative
that matters: the Buy button transmits an id and never a price.

**Payouts could be requested but never paid.** `/api/admin-payouts` was complete
and `/admin` never called it — a creator could request a withdrawal nobody could
action. Worse, the ledger's decision predicate was `status = 'requested'` alone,
so the *approved → paid* step the endpoint tells you to take could never
succeed: an approved withdrawal was stuck, and only a hand-edit of the database
could record that money had left. Both fixed; the desk is in `/admin`.

**`/api/economy` was public.** It answers "what does each SKU cost us against
what we charge" — provider cost per top-up, per subscription month, per 3D
forge, plus fixed overhead and the price floors. No key, no rate limit. Anyone
with the URL could read the commercial position of the business. Now behind
`MODERATION_KEY` like `/api/traffic`, failing closed, with a regression test.

**`npm test` now exists.** The suite was only runnable by someone who already
knew an undocumented ritual, which is exactly how `tests/t2b.js` sat permanently
red and `tests/t6` reported a passing narrative while asserting nothing. One
command builds and runs all 27 files — **578 assertions** — and a file that
prints failures while exiting 0 is now counted as failing.

Also cleared: a GitHub Pages workflow that had failed **125 times** deploying a
copy of the site with no API (deleted — Vercel is the deployment); `t2b`
(superseded and permanently throwing — removed); `/api/checkout` reflecting raw
input in an error body; and the thirteen documents that exist twice, in `docs/`
and `frontend/specs/`, with nothing detecting drift (`t23`, 54 assertions).

## Testers are funded, everyone else is gated — shipped 18 Aug

Signup used to hand every verified email **2,000 real ACUs** — £20 of spendable AI
credit per address, with a self-serve refill on top. That was a free tier nobody
decided to build, and it contradicted the standing rule. Wallets now carry one of
three categories, defined once in `shared/payments.ts`:

| | who sets it | credit |
|---|---|---|
| `standard` | public signup | **zero** — tops up to forge |
| `tester` | an admin, via `/admin` → "Make tester" | refills itself to `TESTER_CEILING_ACU` (20,000) |
| `purchased` | verified Stripe settlement | **terminal** — can never be reclassified |

The point of the terminal rule: nobody turns a paying customer into a free-refill
account, by accident or otherwise. The refill's guards are all in one conditional
UPDATE (tester · below the ceiling · past the cooldown), so two concurrent refills
cannot both credit. 29 assertions in `tests/t6-freeacu.js`, plus 10 in a real
browser in `tests/t22-tester-designation.mjs`.

**Existing wallets were deliberately NOT migrated.** Every row created before this
is still `tester`, because reclassifying live accounts is a decision, not a
migration. Open `/admin`, load the wallet list, and press "Revoke tester" on
everyone who is not actually a tester — the column default now creates gated
accounts, so this is a one-time pass.

## Charge on accept — shipped 18 Aug

A creator is no longer charged for a build they do not keep. The forge takes a HOLD
(250 3D / 150 2D) but collects nothing. Publishing the game, or spending an Enhance
pass on it, settles it to what the run actually cost (~40-95) and refunds the rest.
Refine, discard or walk away and the whole hold returns; an undecided hold is swept
back after 24 hours. This closes the case that mattered: a build that RENDERS but is
worthless used to be charged in full, and the render watchdog only covered builds
that drew nothing. 25 assertions in `tests/t21-charge-on-accept.js`.

## Forge holds were blocking paying work — FIXED 18 Aug

"Not enough ACUs" on a 1,068 balance, with the platform demo game shown instead of
the build. The 3D forge RESERVED 1,200 ACU up front, but a real 3D build settles at
40-51 — the hold was 23x the cost, so a creator with enough for ~20 games could not
start one. A hold is not a price: it is refunded in the same request, so no charge
changes. Set to 250 for 3D and 150 for 2D, against a worst measured settle of 93.
*(Superseded 11 Sep: 750 and 500, because the output budgets that decide the settle
were raised — see "A forge must finish" at the top.)*

## Blueprint blocker — FIXED 18 Aug

"Blueprint generation failed — Expected ',' or ']' after array element in JSON at
position 6220". Not a malformed model reply: a TRUNCATED one, cut in the wrong place
by us. Extraction ran `indexOf("{")` to `lastIndexOf("}")`, so a reply that stopped
mid-array ended on a nested object's brace, leaving an unclosed array. Three causes,
all fixed: balanced-brace extraction that returns null rather than a broken slice,
max_tokens 4000 -> 8000, and a claude -> gemini -> openai chain (the blueprint had ONE
provider while the game path had three). 20 assertions in `tests/t20-blueprint-json.js`.

## The forge diagnosis — 18 Aug, from /api/forge-log + /api/provider-selftest

- **No forge has run since 12 Aug 16:03.** The sea/sky fixes landed 14 Aug, so the
  runtime that painted an ocean over every sky was live for every build Justin ever judged.
- **All three providers are healthy** (anthropic 2.2s, gemini 3.9s, openai 2.0s). The
  Gemini 403 is resolved.
- **Every successful build in the log shipped from openai/gpt-4o.** The chain led with
  openai because on 2 Aug Claude truncated and Gemini was 403 — but Claude truncated
  because there was no runtime yet and the prompt asked for 800-1100 lines. The runtime
  landed 9 Aug; the target is now 260-420. That evidence was stale.
- **The real defect: openai's 3D build is a STUB.** /api/forge-selftest, full size:
  gemini 39.2s / 35,973 bytes / 9,520 tokens OK · openai 24.6s / **8,411 bytes** / 1,809
  tokens OK · claude 159.1s TRUNCATED. openai's build is smaller than Dino Island
  (10,975 bytes), the leanest complete game on the runtime — it boots the engine, passes
  every structural gate, and is nothing to play. That is what shipped from every recorded
  forge. **3D now leads with gemini**, the only provider producing a complete build.
- **A substance floor rejects sub-9,500-byte 3D builds** (demoted to fallback, not
  discarded), so a stub can never ship again while a fuller build exists.
- **BUILD_ID now comes from the deployed commit.** It read `2026-08-12.77` on 18 Aug, so
  it could not answer whether a push was live.

## Waiting on Justin

| # | Thing | Detail |
|---|---|---|
| ~~1~~ | ~~Upload the asset packs~~ | **DONE 2 Oct.** All 28 character packs are in and ingested; the library is 2,601 models, 291 animated. See "The character library is complete" at the top. |
| 2 | **Forge a 3D game and send the log** | **Still the one that matters, and now six weeks old.** Attempted 22 Aug: the first run died on a runtime TypeError (fixed), the second shipped two models on an empty field (a gate now refuses that). Still no build Justin has judged good. Send `/api/forge-log` — `provider`, `bytes`, `models` — or the file from **View Build Source**. The library is no longer any part of the excuse: 2,601 models, 291 animated, all load. |
| 2b | **Gate the legacy wallets** | Every account created before 18 Aug is still `tester` and can refill itself for free. One pass through `/admin` → "Revoke tester" on everyone who is not a real tester. |
| 3 | **Set `NEWSLETTER_SECRET` in Vercel** | Any long random string. Without it the unsubscribe link still works, but the token is not signed, so anyone could unsubscribe another address. |
| 4 | **Confirm the newsletter send** | It is live but has never sent to a real inbox. Run `GET /api/newsletter?dry=1` with `x-moderation-key` first — it reports the audience size and sends nothing. |
| ~~5~~ | ~~ROTATE THE NEON PASSWORD~~ | **DONE — Justin, 11 Sep.** The credential was exposed in `d27bde2` in a public repository and has been rotated. Note for the record: rotation is the fix, and the old literal remains in git history forever — it is dead, not absent. The rule it produced stands: never write a credential into this file. |
| 6 | **Add three Stripe webhook events** | The leak fixes only fire if Stripe sends the events. In Developers → Webhooks, add **`customer.subscription.updated`**, **`invoice.payment_failed`** and confirm **`charge.refunded`** is on. Without `customer.subscription.updated` a lapsed subscription keeps its commission rate — leak #5 stays open no matter what the code says. |
| 7 | **Check the dunning setting** | Billing → Subscriptions → "Manage failed payments". If it is set to **mark unpaid** rather than **cancel**, `customer.subscription.deleted` never fires at all. Either setting is now handled, but knowing which one is live tells you how long a non-payer keeps their plan. |
| ~~8~~ | ~~Decide the free-play question~~ | **DECIDED 25 Aug: "keep both as they are."** Priced games need an entitlement, unpriced games play for anyone, and the 14-day clearing window stands. Both recorded at the top of this file — do not reopen either on inference. |

### Confirmed done by Justin — 11 Sep

These were the top of the blocker list and they are cleared. **Reported by
Justin, not verified by me** — this environment cannot reach Vercel, Neon or the
Firebase console, and that distinction is worth keeping in the record:

- **All AI provider keys are set in Vercel**, not just Anthropic. That closes the
  single-provider risk: `/api/health` should now report `forge.leadProvider:
  "gemini"` with two fallbacks behind it.
- **The Neon password is rotated.**
- **The Firestore rules are deployed.**

**What this changes.** The blocker list I have been repeating is now wrong, and
the honest remaining list is much shorter — and one item on it dominates
everything else. See below.

## Waiting on me — nothing

Everything asked for is committed and pushed. Nothing half-finished.

---

## Live

- **3 reference games**: `/games/midnight-post`, `/games/wonderverse`, `/games/dino-island` —
  all verified in a real browser at desktop and phone size; Midnight Post is played
  start-to-finish by `tests/t26`. All three are on the arcade shelf and in the sitemap.
- **JOSHRIX 3D runtime** (`assets/vendor/joshrix3d-1.js`) — owns canvas, loop, sky, ground,
  lights, shadows, overlays, HUD, input, audio, particles. Games write only the concept.
- **2,435 models / 2,553 sprites**, every one load-tested in a browser before shipping.
- **`/features`** pillar page + 36 blog topics (22 feature-driven, 14 editorial).
- **Cookieless analytics** + a funnel endpoint that says in plain words where acquisition breaks.
  Campaign clicks are tagged `?ref=newsletter` so email traffic is not counted as direct.
- **Weekly newsletter** (`/api/newsletter`, cron Tue 10:00 UTC) to every registered account:
  4 rotating capabilities + fresh blog posts + new arcade games, ~14 links per issue.
  One-click unsubscribe at `/unsubscribe`. Sends are claimed per address per ISO week,
  so a retried cron cannot mail anyone twice.
- **PWA menu** on all 32 pages.
- **Launch screens** on every installable page (34 incl. both games and `/play/<id>`):
  32 iOS images across 16 devices x 2 orientations, injected from `frontend/assets/splash.js`.
  Android uses the manifest's `background_color` + 512 icon and needs no images.
  Regenerate with `node tools/make-splash.mjs` after changing the device table.

## Known gaps, stated plainly

- **The forge has still never produced a game Justin judged good.** This is the only thing that
  matters and it is four weeks old. Two attempts on 22 Aug: one died on `G.get().material` being
  undefined, one shipped a lone character and a crate on a bare disc in daylight. Both causes are
  fixed — `G.tint()` exists and the engine floor now demands five library models — but "fixed"
  means the failure cannot recur, not that the next build is good.
- ~~Only 10 human characters~~ **2,601 models across 35 packs, 291 animated, complete since
  2 Oct.** All 28 purchased character packs are in and ingested, and every model loads in a real
  browser. The library is not the constraint and has not been for six weeks; what the forge does
  with it is.
- ~~Reading a real FBX is untested~~ **159 real `.fbx` files are in the repository** and the 156
  models in `packs/quaternius-fbx` were produced from them, so the FBX path has run for real.
  `tests/t17` still exercises it only in pieces rather than end to end.
- **Zero customers.** SEO on a new domain is months, not weeks. The fast organic channel is
  shareable game links, which depends on the forge working.
- **`t26` is still intermittent — roughly 1 full-suite run in 3.** It passes every time on its
  own and fails only under the load of the whole suite, always on the same assertion (the
  autopilot delivering 1 parcel of 8). I paced it off `G.elapsed` rather than wall-clock on
  22 Aug, which fixed the worst of it but not all of it: the browser is still competing with
  two other Playwright files for CPU, and a starved autopilot steers badly. It is a test
  problem, not a game problem — Midnight Post plays correctly every time a human or a
  standalone run drives it. Not chased further because nothing in the money work touches it,
  but it should not be read as a green suite until it stops.

## Still open, and honestly named

| Thing | Why it is still open |
|---|---|
| **Stripe Connect onboarding** | Until this is done, payouts leave by hand: the desk records the decision, you move the money, then mark it paid. Needs your Stripe account, not code. |
| **Backup / restore drill** | Neon snapshots have never been restored. Take one manual snapshot before announcing. |
| **Live payment cycle test** | `tests/live-payment-cycle.md` has never been run against real Stripe. Needs live keys. |
| ~~No sound library~~ | **CLOSED 22 Aug in code, not by a download.** `G.sfx()` is 20 designed sounds and `G.ambience()` is 7 looping beds, all synthesised — no files, no dependency, no page weight. The engine floor now refuses a 3D build where nothing the player does makes a sound. |
| **2D port of the runtime** | The 3D runtime owns canvas, loop, lights, HUD, input. The 2D lane still has the model write all of that each time. |
| **`GAP-ANALYSIS.md` is published at `/docs`** | It is a forensic list of the platform's own weaknesses, served publicly. Not a defect — a decision. Say if you want it unpublished. |

---

## Environment limits (why some things can only be done by Justin)

- No AI provider keys here → **I cannot run a forge.**
- Proxy blocks joshrix.com, quaternius.com, poly.pizza, mixamo.com → **I cannot see the live
  site or download assets.**
- GitHub clone/push works. Playwright + Chromium works, so anything servable locally can be
  rendered and screenshotted.

## Standing rules

No free AI — every account pays · `MODERATION_KEY` is the only admin credential and is never
shared · never commit secrets · branch is `claude/joshrix-studio-branding-hzl94h`.
