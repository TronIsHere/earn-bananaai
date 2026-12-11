import { NextResponse } from "next/server";
import { listAdminReferrals } from "@/lib/earn-referrals";
import { requireAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Clicks, signups and purchases per creator code. */
export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.status === 401 ? "وارد شوید" : "دسترسی مجاز نیست" },
      { status: auth.status }
    );
  }

  try {
    return NextResponse.json(await listAdminReferrals());
  } catch (error) {
    console.error("Error loading admin referrals:", error);
    return NextResponse.json({ error: "خطای داخلی سرور" }, { status: 500 });
  }
}
