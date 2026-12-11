import { NextRequest, NextResponse } from "next/server";
import { hashRequestIp } from "@/lib/analytics";
import { recordReferralClick, referralDestination } from "@/lib/earn-referrals";
import { getRequestIp } from "@/lib/otp-rate-limit";

export const dynamic = "force-dynamic";

/**
 * Creator tracking link. Counts the click, then sends the visitor to BananaAI
 * signup with `?ref=CODE`. An unknown code still lands on BananaAI, just
 * without a ref, so a mistyped link never dead-ends.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code: rawCode } = await context.params;

  let code: string | null = null;
  try {
    const result = await recordReferralClick({
      rawCode,
      ipHash: hashRequestIp(getRequestIp(request)),
      userAgent: request.headers.get("user-agent"),
    });
    code = result.code;
  } catch (error) {
    // Losing a click count must not cost the visit.
    console.error("Error recording referral click:", error);
  }

  const destination = referralDestination(code);
  const response = NextResponse.redirect(
    destination ?? new URL("/", request.url),
    302
  );
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
