import { NextResponse } from "next/server";
import {
  ensureCreatorCode,
  getCreatorReferralStats,
  isAttributionConfigured,
} from "@/lib/earn-referrals";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The signed-in creator's code and what it has brought in so far. */
export async function GET() {
  const session = await requireSession();
  if (!session) {
    return NextResponse.json({ error: "وارد شوید" }, { status: 401 });
  }

  try {
    const code = await ensureCreatorCode(session.user.id);
    if (!code) return NextResponse.json({ code: null, stats: null });
    const stats = await getCreatorReferralStats(session.user.id);
    return NextResponse.json({
      code,
      stats,
      signupTracking: isAttributionConfigured(),
    });
  } catch (error) {
    console.error("Error loading creator referrals:", error);
    return NextResponse.json({ error: "خطای داخلی سرور" }, { status: 500 });
  }
}
