/**
 * SERVER-VERIFIED IDENTITY.
 *
 * The hole this closes (P0, found 28 Aug): POST /api/wallet-init {email} handed
 * back that email's walletId. No password, no token, no proof of ownership — and
 * a walletId is the bearer secret for everything, including POST /api/payout,
 * which takes the wallet AND the destination from the same request body. Knowing
 * somebody's email address was enough to withdraw their earnings.
 *
 * The frontend has always signed users in with Firebase and has exposed
 * `window.jxAuth.idToken()` since it was written. The backend simply never asked
 * for it: `grep -rln firebase api/` returned nothing. So the credential now is
 * the Firebase ID token — a thing Google signed — and walletId goes back to
 * being what it should always have been, a database key that proves nothing.
 *
 * NO NEW DEPENDENCY. A Firebase ID token is an RS256 JWT; node:crypto verifies
 * it against Google's published X.509 certs. firebase-admin would pull a large
 * transitive tree into every serverless function to do the same four checks.
 */
import { createVerify, X509Certificate } from "node:crypto";
import { FIREBASE_PROJECT_ID } from "../shared/firebase";

/** Google's public signing certificates for Firebase ID tokens. */
const CERT_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

/** Clock skew tolerance. Serverless clocks drift; a user must not be logged out
 *  because a container was thirty seconds fast. */
const SKEW_SECONDS = 60;

type Certs = Record<string, string>;
let cache: { keys: Certs; expiresAt: number } | null = null;

async function googleCerts(): Promise<Certs> {
  if (cache && Date.now() < cache.expiresAt) return cache.keys;
  try {
    const res = await fetch(CERT_URL);
    if (!res.ok) throw new Error(`cert endpoint returned ${res.status}`);
    const keys = (await res.json()) as Certs;
    // Honour Google's own cache lifetime; they rotate roughly daily.
    const m = /max-age=(\d+)/.exec(res.headers.get("cache-control") ?? "");
    cache = { keys, expiresAt: Date.now() + (m ? Number(m[1]) * 1000 : 3600_000) };
    return keys;
  } catch (err) {
    // A transient network failure must not log everybody out. Stale certs still
    // verify correctly — rotation is gradual and old keys stay valid for days —
    // so an expired cache is far better than refusing every request.
    if (cache) return cache.keys;
    throw err;
  }
}

const b64url = (s: string) => Buffer.from(s, "base64url");

export type VerifiedUser = {
  uid: string; email: string | null; emailVerified: boolean;
  /** When this person last actually AUTHENTICATED, as epoch seconds.
   *  Not the same as `iat`: a token refresh moves `iat` every hour while
   *  `auth_time` stays at the moment the password or provider was used. That
   *  difference is the whole value of the claim — see requireFreshAuth. */
  authTime: number | null;
};

/**
 * Verify a Firebase ID token. Returns the user, or null for ANY failure —
 * callers must not be able to tell a forged token from an expired one.
 *
 * Checks, in the order that costs least: shape, algorithm, claims, then the
 * signature. `alg` is pinned to RS256 explicitly, because the classic JWT
 * forgery is a token that says `alg: "none"` and carries no signature at all.
 */
export async function verifyIdToken(token: string): Promise<VerifiedUser | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const header = JSON.parse(b64url(parts[0]).toString("utf8"));
    if (header.alg !== "RS256" || !header.kid) return null;

    const payload = JSON.parse(b64url(parts[1]).toString("utf8"));
    const now = Math.floor(Date.now() / 1000);
    const project = FIREBASE_PROJECT_ID;
    if (!project) return null;
    // A token minted by a DIFFERENT Firebase project is signed by the same
    // Google key and would otherwise verify perfectly — `aud` is the only thing
    // separating our users from every other Firebase app in the world.
    if (payload.aud !== project) return null;
    if (payload.iss !== `https://securetoken.google.com/${project}`) return null;
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    if (typeof payload.exp !== "number" || payload.exp + SKEW_SECONDS < now) return null;
    if (typeof payload.iat !== "number" || payload.iat - SKEW_SECONDS > now) return null;

    const certs = await googleCerts();
    const pem = certs[header.kid];
    if (!pem) return null;                       // unknown signing key
    const ok = createVerify("RSA-SHA256")
      .update(`${parts[0]}.${parts[1]}`)
      .verify(new X509Certificate(pem).publicKey, b64url(parts[2]));
    if (!ok) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === "string" ? payload.email : null,
      emailVerified: payload.email_verified === true,
      authTime: typeof payload.auth_time === "number" ? payload.auth_time : null,
    };
  } catch {
    return null;                                  // malformed input is a failure, not a crash
  }
}

/** Pull the bearer token off a request. Header only — never a query string,
 *  which is the mistake this whole change exists to stop repeating. */
export function bearerToken(req: any): string | null {
  const h = req?.headers?.authorization ?? req?.headers?.Authorization;
  if (typeof h !== "string") return null;
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m ? m[1].trim() : null;
}

/** Verify whoever is calling, or null if they presented nothing valid. */
export async function callerIdentity(req: any): Promise<VerifiedUser | null> {
  const token = bearerToken(req);
  return token ? verifyIdToken(token) : null;
}

/**
 * IS THIS CALLER ALLOWED TO ACT ON THIS WALLET?
 *
 * Found by audit on 12 Dec 2026. A wallet id was effectively a bearer
 * credential: `/api/forge-game` and friends took `walletId` from the request
 * body, confirmed the wallet existed and had balance, and then SPENT FROM IT —
 * with nothing proving the caller owned it. Anyone who learned a wallet id
 * could burn that person's ACUs, read their unpublished games, or see their
 * campaign figures.
 *
 * Wallet ids are not secret enough to carry that weight. They travel in query
 * strings (`?w=`, `?walletId=`), which end up in browser history, `Referer`
 * headers, screenshots and server logs; and every response on this platform
 * sends `Access-Control-Allow-Origin: *`, so any website could make those reads
 * once it had one.
 *
 * The binding already existed and was simply not enforced: `wallets.firebase_uid`
 * is set when a signed-in person claims their wallet. So the rule is:
 *
 *   A wallet that is BOUND to a Firebase account may only be acted on by a
 *   caller presenting a verified ID token for that same account.
 *
 * A wallet with no `firebase_uid` is an anonymous Studio wallet that predates a
 * sign-in; it keeps working exactly as before, because breaking those would log
 * real creators out of their own work. Those wallets hold no purchased balance
 * worth stealing until they are claimed, and claiming binds them.
 *
 * Returns null when the call may proceed, or a {status, error} to return.
 */
export async function walletAccessDenied(
  sql: any, req: any, walletId: string,
): Promise<{ status: number; error: string } | null> {
  if (!sql || !walletId) return null;
  let bound: string | null = null;
  let balance = 0;
  try {
    const rows = (await sql`SELECT firebase_uid, balance FROM wallets WHERE id = ${walletId}`) as Array<{ firebase_uid: string | null; balance: number | string }>;
    if (!rows.length) return null;                 // unknown wallet: the caller's own 401/404 is the better answer
    bound = rows[0].firebase_uid ?? null;
    balance = Number(rows[0].balance ?? 0);
  } catch {
    /* A failed lookup must not become an open door. If the wallets table cannot
       be read, nothing can be authorised against it. */
    return { status: 503, error: "Wallet ownership could not be verified right now. Try again shortly." };
  }
  if (!bound) {
    /* AN UNBOUND WALLET WITH MONEY IN IT IS THE ONE CASE THIS GUARD CANNOT
       SECURE, because there is no account to prove anything against.
       /api/topup now requires a signed-in buyer, so no new wallet can reach
       this state. These are the ones that got there first.
       Refused rather than allowed — ACUs are money — but with the recovery in
       the message: signing in with the address that paid claims the wallet
       through claimWalletForUid, and the balance comes with it. */
    if (balance > 0) {
      return {
        status: 401,
        error: "This wallet holds a balance but is not linked to an account yet. Sign in with the email address you paid with and it will be claimed automatically, balance included.",
      };
    }
    return null;                                   // empty anonymous wallet: nothing to steal, unchanged
  }

  const caller = await callerIdentity(req);
  if (!caller) {
    return { status: 401, error: "This wallet belongs to a signed-in account. Sign in and retry — the app sends your session automatically." };
  }
  if (caller.uid !== bound) {
    /* Deliberately the same wording as the unauthenticated case: telling a
       stranger that the wallet exists and belongs to someone else is a fact
       they should not be given. */
    return { status: 403, error: "That wallet belongs to a different account." };
  }
  return null;
}

/**
 * STEP-UP: HAS THIS PERSON SIGNED IN RECENTLY, NOT JUST RECENTLY REFRESHED?
 *
 * A stolen or borrowed session is the ordinary way an account is emptied — a
 * shared laptop, a session cookie lifted from a device, a phone left unlocked.
 * None of that is defeated by a valid ID token, because the token stays valid
 * and refreshes itself for as long as the thief holds it.
 *
 * `auth_time` is the one claim that does not move on refresh: it is the moment
 * the password or provider was actually used. Requiring it to be recent before
 * money LEAVES the platform means a stolen session alone is not enough — the
 * attacker needs the credential too.
 *
 * This is NOT multi-factor authentication and is not a substitute for it. MFA
 * proves a second factor; this proves the first factor was used lately. It is
 * what can be enforced without the Identity Platform upgrade that real MFA
 * needs, and it closes the "silent session theft drains the balance" path.
 *
 * FAILS CLOSED. A token with no auth_time is treated as stale: every genuine
 * Firebase ID token carries the claim, so its absence means something other
 * than Firebase minted it.
 */
export const FRESH_AUTH_SECONDS = 15 * 60;

export function staleAuth(user: VerifiedUser | null, maxAgeSeconds = FRESH_AUTH_SECONDS): { status: number; error: string } | null {
  if (!user) return { status: 401, error: "Sign in to continue." };
  if (typeof user.authTime !== "number") {
    return { status: 401, error: "Sign in again to continue — this session cannot prove when it was authenticated." };
  }
  const age = Math.floor(Date.now() / 1000) - user.authTime;
  if (age > maxAgeSeconds) {
    return {
      status: 401,
      error: `For your security, sign in again before moving money. This session last authenticated ${Math.floor(age / 60)} minutes ago.`,
    };
  }
  return null;
}
