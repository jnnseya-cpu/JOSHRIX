/**
 * POST /api/forge-refund — refund a forge that generated but failed to RENDER.
 * Body: { walletId, forgeId }
 * The Studio playtest calls this when its render watchdog reports the build drew
 * nothing (zero-size canvas, no canvas, or an uncaught error). The charge id is
 * single-use and tied to the paying wallet, and is only ever issued after a real
 * 300-ACU debit — so a refund can never exceed what was paid and cannot be farmed.
 */
import { getDb, ensureGameSchema, claimForgeRefund, creditWallet, getWallet, recordForgeLog } from "./_ledger";
import { failing } from "./_observe";
import { walletAccessDenied } from "./_auth";
import { rateLimit, tooMany, clientIp, abusive } from "./_guard";

export default async function handler(req: any, res: any) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const { walletId, forgeId, provider, reason } = (req.body ?? {}) as Record<string, string>;
  if (!walletId || !forgeId) return res.status(400).json({ error: "walletId and forgeId required" });

  const sql = getDb();
  if (await abusive(sql, req, res)) return;
  /* A limit where there was none. Found by audit 12 Dec 2026: this endpoint
     reads or moves something that belongs to a person, and an unlimited
     endpoint is an enumeration tool and a bill. */
  if (sql) {
    const _rl = await rateLimit(sql, "refund:" + clientIp(req), 30, 3600);
    if (!_rl.ok) return tooMany(res, _rl.retryAfter, "refund requests");
  }
  /* OWNERSHIP BEFORE ANYTHING ELSE. A wallet id is not a credential: it travels
     in query strings and logs, and every response here allows any origin. If
     this wallet is bound to a signed-in account, the caller must prove they are
     that account. See walletAccessDenied in api/_auth.ts. */
  {
    const denied = await walletAccessDenied(sql, req, String(walletId ?? ""));
    if (denied) return res.status(denied.status).json({ error: denied.error });
  }
  if (!sql) return res.status(200).json({ refunded: false, reason: "no ledger" });

  try {
    await ensureGameSchema(sql);
    // The crash reason from the client-side render watchdog lands in the same
    // server-side forge log as generation failures — /api/forge-log shows WHY a
    // build died on screen, not just that a refund happened.
    if (typeof reason === "string" && reason.trim()) {
      try {
        await recordForgeLog(sql, {
          provider: "renderfail" + (provider && typeof provider === "string" ? ":" + provider.slice(0, 16) : ""),
          error: reason.slice(0, 600),
        });
      } catch { /* diagnostics are best-effort */ }
    }
    const amount = await claimForgeRefund(sql, forgeId, walletId);
    if (amount === null) {
      // unknown id, wrong wallet, or already refunded — return current balance, no double credit
      const w = await getWallet(sql, walletId);
      return res.status(200).json({ refunded: false, ...(w ? { balanceAfter: Number(w.balance) } : {}) });
    }
    const balanceAfter = await creditWallet(sql, walletId, amount);
    return res.status(200).json({ refunded: true, amount, ...(balanceAfter !== null ? { balanceAfter } : {}) });
  } catch (err: any) {
    return failing(res, "forge.refund", err, "Refund failed");
  }
}
