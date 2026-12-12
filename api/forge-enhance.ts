/**
 * POST /api/forge-enhance — the Polish Agent raises a build's production value.
 * Body: { html, walletId?, notes?, language? }
 * Returns: { html, provider, acuCharge, forgeId?, balanceAfter? }
 *
 * The no-limits mechanism: one generation pass has a token ceiling, stacked passes
 * don't. Each pass takes the CURRENT build and returns a higher-fidelity version of
 * the same game; creators repeat as often as they like. Billing is the platform
 * model: 4x the metered AI cost of the pass (ENHANCE_HOLD held upfront, settled to
 * actual, unused hold refunded instantly). A pass that fails to render client-side
 * auto-refunds via the forge_charges ledger like any forge.
 */
import { randomUUID } from "crypto";
import { clientIp, rateLimit, tooMany, forgeDisabled, ledgerRequired, abusive } from "./_guard";
import { enhanceGameHtml, looksPlayable, acuChargeForUsage, ENHANCE_HOLD, FORGE_MIN_CHARGE } from "./_gateway";
import { getDb, ensureGameSchema, debitWallet, creditWallet, recordForgeCharge, acceptForgeCharge } from "./_ledger";
import { failing } from "./_observe";
import { walletAccessDenied } from "./_auth";

export default async function handler(req: any, res: any) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const _noLedger = ledgerRequired(getDb());
  if (_noLedger) return res.status(503).json({ error: _noLedger, mode: "no_ledger" });
  const _paused = forgeDisabled();
  if (_paused) return res.status(503).json({ error: _paused });

  const _sql = getDb();
  if (_sql) {
    const _rl = await rateLimit(_sql, "enhance:" + clientIp(req), 20, 3600);
    if (!_rl.ok) return tooMany(res, _rl.retryAfter, "polish passes");
  }

  const { html, walletId, notes, language, baseForgeId } = (req.body ?? {}) as Record<string, string>;

  /* OWNERSHIP BEFORE ANY SPEND. A wallet id is not a credential: it travels in
     query strings and logs, and every response here allows any origin. If this
     wallet is bound to a signed-in account, the caller must prove they are that
     account. See walletAccessDenied in api/_auth.ts. */
  {
    const denied = await walletAccessDenied(_sql, req, String(walletId ?? ""));
    if (denied) return res.status(denied.status).json({ error: denied.error });
  }

  /* OWNERSHIP BEFORE ANY SPEND. A wallet id is not a credential: it travels in
     query strings and logs, and every response here allows any origin. If this
     wallet is bound to a signed-in account, the caller must prove they are that
     account. See walletAccessDenied in api/_auth.ts. */
  {
    const denied = await walletAccessDenied(_sql, req, String(walletId ?? ""));
    if (denied) return res.status(denied.status).json({ error: denied.error });
  }
  if (!html || typeof html !== "string" || !looksPlayable(html)) {
    return res.status(400).json({ error: "Body must include the current game `html` (a real 2D canvas or 3D WebGL build)." });
  }
  if (html.length > 600_000) {
    return res.status(400).json({ error: "Game file too large to enhance (max 600KB)." });
  }

  const sql = getDb();
  if (await abusive(sql, req, res)) return;
  let balanceAfter: number | null = null;
  if (sql) {
    if (!walletId) return res.status(402).json({ error: "No wallet — open the Studio to initialise your ACU wallet." });
    try {
      await ensureGameSchema(sql);
      // ACCEPT: spending an Enhance pass on a build is the creator keeping it, so
      // the ORIGINAL forge settles now — charged what it cost, remainder returned.
      // Done before this pass's own hold so the refund is available to fund it.
      if (baseForgeId && typeof baseForgeId === "string") {
        try {
          const settled = await acceptForgeCharge(sql, baseForgeId, walletId);
          if (settled && settled.refund > 0) await creditWallet(sql, walletId, settled.refund);
        } catch { /* reconciliation catches strays */ }
      }
      balanceAfter = await debitWallet(sql, walletId, ENHANCE_HOLD);
    } catch (err: any) {
      return failing(res, "forge.enhance.walletCheck", err, "Wallet check failed");
    }
    if (balanceAfter === null) {
      return res.status(402).json({ error: `Not enough ACUs (an enhance pass holds ${ENHANCE_HOLD}; the unused part refunds when it settles). Top up at /wallet.html.`, acuCharge: ENHANCE_HOLD });
    }
  }

  const refundHold = async () => {
    if (sql && walletId && balanceAfter !== null) {
      try { await creditWallet(sql, walletId, ENHANCE_HOLD); } catch { /* reconciliation */ }
    }
  };

  try {
    const out = await enhanceGameHtml(html, { notes, language });
    if (out.provider === "demo" || !looksPlayable(out.html)) {
      await refundHold();
      return res.status(502).json({ error: "Polish Agent unavailable or produced no playable file — hold refunded." });
    }
    // metered settlement: 4x actual cost of this pass, unused hold back instantly
    const meterKey = out.provider === "claude" ? "claude-sonnet-5" : out.provider;
    const settled = Math.max(FORGE_MIN_CHARGE, out.usage ? acuChargeForUsage(meterKey, out.usage) : FORGE_MIN_CHARGE * 2);
    if (sql && walletId && balanceAfter !== null && settled !== ENHANCE_HOLD) {
      try {
        if (settled < ENHANCE_HOLD) {
          const nb = await creditWallet(sql, walletId, ENHANCE_HOLD - settled);
          if (nb !== null) balanceAfter = nb;
        } else {
          const nb = await debitWallet(sql, walletId, settled - ENHANCE_HOLD);
          if (nb !== null) balanceAfter = nb;
        }
      } catch { /* settlement best-effort */ }
    }
    let forgeId: string | undefined;
    if (sql && walletId && balanceAfter !== null) {
      forgeId = randomUUID();
      try { await recordForgeCharge(sql, forgeId, walletId, settled); } catch { forgeId = undefined; }
    }
    return res.status(200).json({ html: out.html, provider: out.provider, acuCharge: settled, ...(forgeId ? { forgeId } : {}), ...(balanceAfter !== null ? { balanceAfter } : {}) });
  } catch (err: any) {
    await refundHold();
    return failing(res, "forge.enhance", err, "Enhance pass failed — hold refunded");
  }
}
