# Security audit — 12 Dec 2026

A deep pass over the whole system looking for anything that makes this platform
vulnerable. What follows is every issue found, what was done, and — the part
that matters — what is still open.

**No system is impenetrable and this one is not. Nothing below should be read
as a claim that it is.**

## Critical — fixed

### 1. A wallet id was a bearer credential

`/api/forge-game` took `walletId` from the request body, confirmed the wallet
existed and had balance, and **spent from it**. Nothing proved the caller owned
it. The same pattern ran through `forge-enhance`, `blueprint`, `growth`
(spending) and `my-games`, `growth-analytics` (private reads).

Wallet ids are not secret enough to carry that: they travel in query strings
(`?w=`, `?walletId=`), so they reach browser history, `Referer` headers,
screenshots and server logs — and every response here sends
`Access-Control-Allow-Origin: *`, so any website could make those reads once it
had one.

**Exploit, confirmed:** with the fix disabled, a request carrying only a
victim's wallet id queued a forge against their balance (HTTP 202) and read
their game list and campaign figures (HTTP 200).

**Fix:** `walletAccessDenied()` in `api/_auth.ts`. A wallet **bound to a
Firebase account** may only be acted on by a caller presenting a verified ID
token for that account. The binding (`wallets.firebase_uid`) already existed and
was simply never enforced. A failed ownership lookup **denies** rather than
allows. The refusal does not reveal whose wallet it is.

**Deliberately unchanged:** a wallet with no `firebase_uid` is an anonymous
Studio wallet from before a sign-in. Those still work without a token, because
breaking them would lock real creators out of unfinished work. They hold no
purchased balance until claimed, and claiming binds them. This is a real
residual risk and is listed again below.

## Medium — fixed

### 2. No rate limit on money or private-data endpoints
`my-games`, `forge-result`, `forge-refund`, `games` (publish) and `game-html`
had none. An endpoint with no limit is an enumeration tool and a bill. Limits
added, sized to the endpoint.

### 3. Credentials compared with `===`
23 comparison sites returned as soon as two bytes differed, leaking how much of
a guess was right. `safeEqual()` (`timingSafeEqual`, length compared separately)
now backs all of them. Low severity over a network and already bounded by
`tooManyBadKeys`, but free to remove.

## Checked and found clean

| Class | Result |
|---|---|
| SQL injection | Every query is a parameterised tagged template. No string-built SQL. |
| XSS (stored/reflected) | No unescaped user field reaches `innerHTML` on any page. The three template-literal sites interpolate internal constants. |
| SSRF | No `fetch()` takes a request-controlled URL. |
| Path traversal | No filesystem read takes request data. |
| Prototype pollution | No `{...req.body}` spread or `Object.assign` from a body. |
| Marketplace tampering | `setListingPrice` carries `AND creator_wallet = walletId`; a stranger repricing someone's game affects zero rows. |
| Webhook forgery | Signature verified on the raw body; tampered body, wrong secret, replayed timestamp and missing header all refused (t49). |
| Publish forgery | A build with no forge hold behind it cannot be published (proven in t52). |
| Secrets in responses | Redaction before any error is logged or returned; t32 scans the tree and git history. |

## Still open — these are real

1. **`'unsafe-inline'` for scripts.** 42 inline `<script>` blocks make it
   unavoidable today. The CSP constrains *where* code loads from, not injected
   inline code. Removing it needs nonces and a refactor of every page.
2. **Anonymous wallets.** A wallet never claimed by a signed-in account is still
   actionable by anyone holding its id. Binding every wallet at creation would
   close it and would change the anonymous Studio flow.
3. **Wallet ids in query strings.** Now authorisation is enforced the exposure
   matters far less, but ids still leak into logs and history. They should move
   to headers or the request body.
4. **Never penetration-tested.** Everything here is code review and automated
   testing against a local database. No one has attacked the running site.
5. **No WAF, no bot protection, no DDoS mitigation** beyond what the host
   provides by default.
6. **Account security rests on Firebase** and the user's own password hygiene.
   No MFA is enforced on creator accounts.
