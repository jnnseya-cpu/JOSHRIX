/**
 * POST /api/topup — pay-in: buy an ACU package.
 * With STRIPE_SECRET_KEY set this creates a REAL Stripe Checkout Session
 * (settlement happens only on the verified webhook — /api/stripe-webhook).
 * Without keys it returns the demo settlement so the flow works pre-launch.
 */
import Stripe from "stripe";
import { TopupRequestSchema, TOPUP_PACKAGES, topupPostings } from "../shared/payments";
import { safeOrigin, clientIp, rateLimit, tooMany } from "./_guard";
import { getDb, setWalletUid } from "./_ledger";
import { callerIdentity, walletAccessDenied } from "./_auth";
import { failing } from "./_observe";

export default async function handler(req: any, res: any) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const _sql = getDb();
  if (_sql) {
    const _rl = await rateLimit(_sql, "topup:" + clientIp(req), 10, 3600);
    if (!_rl.ok) return tooMany(res, _rl.retryAfter, "payment attempts");
  }

  const parsed = TopupRequestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid top-up request", issues: parsed.error.issues.slice(0, 3) });
  const pkg = TOPUP_PACKAGES.find((p) => p.id === parsed.data.packageId)!;

  /* MONEY ONLY LANDS IN A WALLET SOMEONE OWNS.
   *
   * Until 12 Dec 2026 this accepted any walletId with no identity at all, so a
   * wallet could hold purchased ACUs while bound to no account — and an unbound
   * wallet is actionable by anyone who learns its id. That was the one case the
   * ownership guard in api/_auth.ts could not help with: there was nothing to
   * prove ownership against.
   *
   * Requiring a signed-in buyer closes it at the source, and is not a change to
   * what the product does: a wallet starts at zero and there is no free AI, so
   * paying is the only thing that makes a wallet worth stealing, and nobody
   * pays without an account to receive the receipt.
   */
  const buyer = await callerIdentity(req);
  if (!buyer) {
    return res.status(401).json({
      error: "Sign in before buying ACUs, so the credit lands in an account you can recover. A balance follows the account, not the browser.",
    });
  }
  if (_sql && parsed.data.walletId) {
    const denied = await walletAccessDenied(_sql, req, String(parsed.data.walletId));
    if (denied) return res.status(denied.status).json({ error: denied.error });
    /* Bind the wallet to the buyer now, so the wallet is owned the moment it is
       worth owning rather than at some later sign-in. */
    try { await setWalletUid(_sql, String(parsed.data.walletId), buyer.uid); } catch { /* bound on next sign-in */ }
  }

  if (process.env.STRIPE_SECRET_KEY) {
    try {
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
      const origin = safeOrigin(req);
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        line_items: [{
          quantity: 1,
          price_data: {
            currency: "gbp",
            unit_amount: pkg.priceMinor,
            product_data: { name: `JOSHRIX ACU top-up — ${pkg.acu.toLocaleString()} ACUs` },
          },
        }],
        metadata: { kind: "acu_topup", packageId: pkg.id, ...(parsed.data.walletId ? { walletId: parsed.data.walletId } : {}) },
        success_url: `${origin}/wallet.html?topup=success`,
        cancel_url: `${origin}/wallet.html?topup=cancelled`,
      });
      return res.status(200).json({
        mode: "live",
        checkoutUrl: session.url,
        intent: { id: session.id, status: "requires_payment", packageId: pkg.id, amountMinor: pkg.priceMinor, acuOnSettlement: pkg.acu },
        note: "ACUs credit ONLY when the verified webhook receives checkout.session.completed.",
      });
    } catch (err: any) {
      return failing(res, "topup.session", err, "Stripe session creation failed");
    }
  }

  return res.status(200).json({
    mode: "demo",
    intent: { id: "pi_demo_" + pkg.id, status: "settled_demo", packageId: pkg.id, amountMinor: pkg.priceMinor, acuCredited: pkg.acu, method: parsed.data.method },
    ledger: { kind: "acu_topup", postings: topupPostings(pkg.priceMinor) },
  });
}
