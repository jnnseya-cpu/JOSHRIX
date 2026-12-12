import { timingSafeEqual } from "node:crypto";
/** Shared request-hardening helpers. */

const ALLOWED_ORIGINS = new Set([
  "https://www.joshrix.com",
  "https://joshrix.com",
  "http://localhost:8787",
  "http://localhost:3000",
]);

/** Stripe success/cancel URLs must never come from attacker-controlled headers. */
export function safeOrigin(req: any): string {
  const o = String(req.headers?.origin ?? "");
  return ALLOWED_ORIGINS.has(o) ? o : "https://www.joshrix.com";
}

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Canonical form for dedupe: lowercase, strip +tags, collapse gmail dots. */
export function normalizeEmail(email: string): string {
  let e = email.trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at === -1) return e;
  let local = e.slice(0, at);
  let domain = e.slice(at + 1);
  const plus = local.indexOf("+");
  if (plus !== -1) local = local.slice(0, plus);
  if (domain === "gmail.com" || domain === "googlemail.com") {
    local = local.replace(/\./g, "");
    // googlemail.com IS gmail.com — without collapsing it, one mailbox counts
    // as two identities and earns two free-credit grants
    domain = "gmail.com";
  }
  return `${local}@${domain}`;
}

/** Email headers must never contain CR/LF (header-injection). */
export function stripHeader(s: string): string {
  return String(s ?? "").replace(/[\r\n]+/g, " ").slice(0, 200);
}

/* ---------------- rate limiting (shared, atomic, Postgres-backed) ----------- */

/** Caller identity for limiting: the real client IP behind Vercel's proxy. */
export function clientIp(req: any): string {
  const xf = String(req.headers?.["x-forwarded-for"] ?? "");
  const first = xf.split(",")[0].trim();
  return (first || String(req.headers?.["x-real-ip"] ?? "") || "unknown").slice(0, 64);
}

/**
 * Fixed-window rate limit, atomic in one statement so concurrent serverless
 * invocations cannot both slip through. Fails OPEN on a database error: a
 * limiter outage must not take the whole platform down with it.
 */
export async function rateLimit(
  sql: any,
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<{ ok: boolean; count: number; retryAfter: number }> {
  try {
    await sql`CREATE TABLE IF NOT EXISTS rate_limits (
      key text PRIMARY KEY,
      window_start timestamptz NOT NULL DEFAULT now(),
      count integer NOT NULL DEFAULT 0
    )`;
    const rows = (await sql`
      INSERT INTO rate_limits (key, window_start, count) VALUES (${key}, now(), 1)
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) THEN 1 ELSE rate_limits.count + 1 END,
        window_start = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) THEN now() ELSE rate_limits.window_start END
      RETURNING count, EXTRACT(EPOCH FROM (window_start + make_interval(secs => ${windowSeconds}) - now()))::int AS retry_after
    `) as Array<{ count: number; retry_after: number }>;
    const count = Number(rows[0]?.count ?? 1);
    return { ok: count <= limit, count, retryAfter: Math.max(1, Number(rows[0]?.retry_after ?? windowSeconds)) };
  } catch {
    return { ok: true, count: 0, retryAfter: 0 };   // fail open, never fail shut
  }
}

/** Standard 429 body. Never reveals the limit policy in detail. */
/**
 * Throttle WRONG admin-key attempts, per IP.
 *
 * MODERATION_KEY is the only credential on this platform: it grants ACUs,
 * designates testers, approves payouts — real money leaving the account — and
 * opens the moderation queue and the margin data. Nothing was counting failed
 * attempts, so it could be guessed at network speed indefinitely, which made
 * the length of the key the only thing standing between an attacker and all of
 * that.
 *
 * Ten attempts per fifteen minutes per IP turns an unlimited online guess into
 * a rate no brute force survives. A CORRECT key is never counted, so an
 * operator who mistypes twice and then gets it right is never locked out, and
 * routine admin work never touches the limit at all.
 *
 * Returns true when it has already sent the 429 — the caller just returns.
 */
export async function tooManyBadKeys(sql: any, req: any, res: any): Promise<boolean> {
  if (!sql) return false;                 // no store: the key check itself still stands
  try {
    const rl = await rateLimit(sql, "adminkey:" + clientIp(req), 10, 900);
    if (rl.ok) return false;
    tooMany(res, rl.retryAfter, "admin key attempts");
    return true;
  } catch {
    return false;                         // never lock an operator out on a DB blip
  }
}

export function tooMany(res: any, retryAfter: number, what = "requests") {
  res.setHeader("Retry-After", String(retryAfter));
  return res.status(429).json({
    error: `Too many ${what} — please wait ${retryAfter < 90 ? retryAfter + " seconds" : Math.ceil(retryAfter / 60) + " minutes"} and try again.`,
    retryAfter,
  });
}

/** Global kill switch: set FORGE_DISABLED=1 in the environment to stop all AI
 *  spend instantly without a deploy. Used by the expensive endpoints. */
export function forgeDisabled(): string | null {
  if (String(process.env.FORGE_DISABLED ?? "") === "1") {
    return process.env.FORGE_DISABLED_MESSAGE || "Game generation is paused for maintenance — your ACUs are untouched. Please try again shortly.";
  }
  return null;
}

/**
 * PAID AI FAILS CLOSED.
 *
 * Every endpoint that spends provider money guarded its wallet check with
 * `if (sql) { ...debit... }`. That reads as "enforce billing when the ledger is
 * configured", and in production it is — but it also means that the moment the
 * ledger is NOT reachable, the wallet check, the balance check and the per-wallet
 * rate limit all vanish together and the endpoint serves unlimited free AI to
 * anyone who asks. A Neon outage, a missing DATABASE_URL on a preview deploy or
 * a fat-fingered environment variable would each turn the platform into a free
 * Claude proxy, and nothing would report it: the requests all return 200.
 *
 * A billing system that switches off when its database blinks is not a billing
 * system. So the paid endpoints now refuse to run without a ledger. The cost of
 * being wrong in this direction is an outage message; the cost of being wrong in
 * the other direction is an unbounded provider bill.
 *
 * Returns a message to send back, or null when the ledger is healthy.
 */
export function ledgerRequired(sql: unknown): string | null {
  if (sql) return null;
  return "Game generation is briefly unavailable — the billing ledger is unreachable, and we do not run builds we cannot account for. Your ACUs are untouched. Please try again in a moment.";
}

/* ---------------- single-use nonces and the security event log ------------- */

/**
 * Claim a nonce. Returns true if it had ALREADY been claimed, which is the
 * caller's signal to reject a replay. One statement, so two serverless
 * instances racing the same nonce cannot both win.
 *
 * Fails CLOSED (reports "already seen") on a database error: a proof-of-work
 * solve that cannot be recorded must not be accepted, or the replay protection
 * is only as strong as an attacker's ability to make the database blink.
 */
export async function claimNonce(sql: any, nonce: string, ttlSeconds = 3600): Promise<boolean> {
  try {
    await sql`CREATE TABLE IF NOT EXISTS used_nonces (
      nonce text PRIMARY KEY,
      created_at timestamptz NOT NULL DEFAULT now()
    )`;
    const rows = await sql`
      INSERT INTO used_nonces (nonce) VALUES (${nonce})
      ON CONFLICT (nonce) DO NOTHING
      RETURNING nonce`;
    // opportunistic cleanup so the table cannot grow without bound
    await sql`DELETE FROM used_nonces WHERE created_at < now() - make_interval(secs => ${ttlSeconds * 24})`;
    return rows.length === 0;
  } catch {
    return true;
  }
}

/** Record something worth a human's attention. Never throws: a security log
 *  that can break the request it is observing would be its own vulnerability. */
export async function recordSecurityEvent(
  sql: any,
  kind: string,
  severity: "info" | "warn" | "block",
  detail: Record<string, unknown>,
): Promise<void> {
  try {
    await sql`CREATE TABLE IF NOT EXISTS security_events (
      id bigserial PRIMARY KEY,
      kind text NOT NULL,
      severity text NOT NULL,
      detail jsonb NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`;
    await sql`INSERT INTO security_events (kind, severity, detail)
              VALUES (${kind}, ${severity}, ${JSON.stringify(detail)}::jsonb)`;
  } catch { /* observation must never break the thing observed */ }
}

/**
 * THE ADMIN CREDENTIAL, READ THE SAME WAY EVERYWHERE.
 *
 * On 20 Nov 2026 /admin answered "Wrong key" against a healthy deployment. A
 * secret pasted into a hosting dashboard from a file or a terminal very often
 * carries a trailing newline or a space, and the stored value then differs from
 * the one a human types by a character nobody can see. The comparison was
 * nineteen separate `process.env.MODERATION_KEY` reads, so there was no single
 * place to be careful in.
 *
 * Leading and trailing whitespace is never part of a key. Trimming both sides
 * removes an entire class of "wrong key" that is not wrong, and weakens nothing:
 * a credential whose security depends on an invisible trailing space is not a
 * credential.
 */
/**
 * CONSTANT-TIME CREDENTIAL COMPARISON.
 *
 * `sent === key` returns as soon as two bytes differ, so the time it takes to
 * answer leaks how much of a guess was right. Over the public internet the
 * noise usually swamps that signal, which is why this is a low finding and not
 * an open door — but it costs one function to remove, and `tooManyBadKeys`
 * already limits how many guesses an attacker gets, so the two together make
 * the whole class uninteresting.
 *
 * Lengths are compared first and separately: timingSafeEqual throws on buffers
 * of different length, and a length difference is not a secret worth hiding.
 */
export function safeEqual(a: string, b: string): boolean {
  const A = Buffer.from(a, "utf8");
  const B = Buffer.from(b, "utf8");
  if (A.length !== B.length) return false;
  try { return timingSafeEqual(A, B); } catch { return false; }
}

export function adminKey(): string | null {
  const k = (process.env.MODERATION_KEY ?? "").trim();
  return k || null;
}

/** The scheduled-run credential, read with the same care. */
export function cronSecret(): string | null {
  const k = (process.env.CRON_SECRET ?? "").trim();
  return k || null;
}

/** Does this request carry the admin credential? Compares trimmed on both
 *  sides, so a header with a stray space is treated as the key it plainly is. */
export function isAdmin(req: any): boolean {
  const key = adminKey();
  if (!key) return false;
  const sent = String(req?.headers?.["x-admin-key"] ?? req?.headers?.["x-moderation-key"] ?? "").trim();
  return sent.length > 0 && safeEqual(sent, key);
}

/* ------------------------------------------------------------------ *
 * ABUSE GUARD — the part of a WAF that can live in the application.
 *
 * A real web application firewall sits IN FRONT of the compute and absorbs
 * volumetric floods before a function ever runs. This is not that, and does not
 * replace it: Vercel's firewall and attack-challenge mode are a dashboard
 * toggle and should be on.
 *
 * What a WAF cannot do, and this can, is understand what the requests MEAN. Two
 * things are enforced here that per-endpoint limits miss:
 *
 *   1. A GLOBAL per-IP budget. Each endpoint had its own limit, so one caller
 *      could sit just under forty separate ceilings at once and never trip any
 *      of them. The budget is across all endpoints.
 *
 *   2. OBVIOUS PROBING, refused outright. A request carrying a path-traversal
 *      sequence, a null byte, an SQL comment terminator or a script tag is not
 *      a user with a strange name — nothing on this platform legitimately sends
 *      those. They are cheap to spot and worth refusing before any handler
 *      allocates a database connection.
 *
 * Both fail OPEN when the database is unavailable, like every other limiter
 * here: a platform that locks everyone out because its limiter is down has
 * turned an outage into a bigger outage.
 * ------------------------------------------------------------------ */

/** Signatures that no legitimate request to this platform contains. Deliberately
 *  short: a long list of clever patterns is a long list of false positives, and
 *  a guard that blocks real creators gets switched off. */
const PROBE_SIGNATURES: Array<[string, RegExp]> = [
  ["path traversal", /\.\.(?:%2f|%5c|\/|\\)/i],
  ["null byte", /%00|\0/],
  ["sql comment", /(?:'|%27)\s*(?:--|#|\/\*)/i],
  ["sql tautology", /(?:'|%27)\s*or\s+(?:'|%27)?1(?:'|%27)?\s*=\s*(?:'|%27)?1/i],
  ["script tag", /<\s*script\b/i],
  ["template injection", /\$\{\s*(?:process|global|require)\b/i],
  ["server-side include", /<!--#\s*(?:exec|include)/i],
];

/** What, if anything, looks like probing in this request. Checked on the URL
 *  and on header values — never on a game concept, which is free text and may
 *  legitimately contain almost anything. */
export function probeSignature(req: any): string | null {
  const parts: string[] = [];
  try {
    parts.push(String(req?.url ?? ""));
    const h = req?.headers ?? {};
    for (const k of ["referer", "user-agent", "x-forwarded-for", "origin"]) {
      if (typeof h[k] === "string") parts.push(h[k]);
    }
  } catch { return null; }
  const hay = parts.join("\n");
  for (const [name, re] of PROBE_SIGNATURES) if (re.test(hay)) return name;
  return null;
}

/**
 * One call at the top of a handler. Returns true when it has already answered
 * the request and the handler must stop.
 *
 * The global budget is deliberately generous — this is a backstop for one
 * caller hammering everything at once, not a substitute for the per-endpoint
 * limits, which stay exactly as they are.
 */
export async function abusive(sql: any, req: any, res: any, budget = 600): Promise<boolean> {
  const probe = probeSignature(req);
  if (probe) {
    try {
      await recordSecurityEvent(sql, "probe_blocked", "block", { signature: probe, ip: clientIp(req), path: String(req?.url ?? "").slice(0, 200) });
    } catch { /* observation must never break the refusal */ }
    res.status(400).json({ error: "That request was refused." });
    return true;
  }
  if (!sql) return false;                      // fail open: see the note above
  try {
    const rl = await rateLimit(sql, "global:" + clientIp(req), budget, 3600);
    if (!rl.ok) { tooMany(res, rl.retryAfter, "requests"); return true; }
  } catch { /* fail open */ }
  return false;
}
