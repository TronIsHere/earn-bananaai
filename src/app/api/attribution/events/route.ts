import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { REFERRAL_REPORT_TYPES } from "@/lib/creator-code";
import {
  isAttributionConfigured,
  isValidAttributionSecret,
  recordReferralReport,
} from "@/lib/earn-referrals";

export const dynamic = "force-dynamic";

const externalId = z.string().trim().min(1).max(100);

const reportSchema = z
  .object({
    type: z.enum(REFERRAL_REPORT_TYPES),
    code: z.string().trim().max(40).optional(),
    externalUserId: externalId,
    externalOrderId: externalId.optional(),
    amountToman: z.number().int().min(0).max(10_000_000_000).optional(),
  })
  .refine((body) => body.type !== "purchase" || Boolean(body.externalOrderId), {
    message: "externalOrderId is required for purchase",
  })
  .refine((body) => body.type !== "signup" || Boolean(body.code), {
    message: "code is required for signup",
  });

/**
 * Server-to-server: BananaAI reports what a creator code led to.
 *
 *   POST /api/attribution/events
 *   Authorization: Bearer <EARN_ATTRIBUTION_SECRET>
 *   { "type": "signup", "code": "K7M2QX", "externalUserId": "u_123" }
 *   { "type": "first_generation", "externalUserId": "u_123" }
 *   { "type": "purchase", "externalUserId": "u_123",
 *     "externalOrderId": "o_9", "amountToman": 250000 }
 *
 * Retries are safe: a repeated event answers `recorded: false`.
 */
export async function POST(request: NextRequest) {
  if (!isAttributionConfigured()) {
    return NextResponse.json(
      { error: "attribution is not configured" },
      { status: 503 }
    );
  }
  if (!isValidAttributionSecret(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const parsed = reportSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "invalid body" },
      { status: 400 }
    );
  }

  try {
    const result = await recordReferralReport(parsed.data);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: "unknown creator code" },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, recorded: result.recorded });
  } catch (error) {
    console.error("Error recording referral report:", error);
    return NextResponse.json({ error: "internal error" }, { status: 500 });
  }
}
