import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import { normalizeInstagramHandle } from "@/lib/instagram";
import { requireAdmin } from "@/lib/session";
import User from "@/models/user";

export const dynamic = "force-dynamic";

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Persian/Arabic digits to ASCII so pasted numbers match. */
function asciiDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** Finds creators by mobile, Instagram handle or name for admin forms. */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.status === 401 ? "وارد شوید" : "دسترسی مجاز نیست" },
      { status: auth.status }
    );
  }

  const q = asciiDigits(request.nextUrl.searchParams.get("q")?.trim() ?? "");
  if (q.length < 2) {
    return NextResponse.json({ users: [] });
  }

  const or: Record<string, unknown>[] = [];
  const digits = q.replace(/\D/g, "");
  if (digits.length >= 3 && digits.length === q.replace(/[\s+-]/g, "").length) {
    // 0912..., 912..., +98912... all match the stored 09xxxxxxxxx.
    const local = digits.replace(/^0098/, "0").replace(/^98(?=9)/, "0").replace(/^9/, "09");
    or.push({ mobileNumber: { $regex: escapeRegex(local) } });
  }
  const handle = normalizeInstagramHandle(q);
  if (handle) {
    or.push({ earnInstagramHandle: { $regex: `^${escapeRegex(handle)}` } });
  }
  const words = q.split(/\s+/).filter(Boolean).map(escapeRegex);
  if (words.length > 0) {
    or.push({
      $and: words.map((word) => ({
        $or: [
          { firstName: { $regex: word, $options: "i" } },
          { lastName: { $regex: word, $options: "i" } },
        ],
      })),
    });
  }

  await connectDB();
  const users = await User.find({ $or: or })
    .select("firstName lastName mobileNumber earnInstagramHandle earnVerificationStatus")
    .sort({ updatedAt: -1 })
    .limit(8)
    .lean();

  return NextResponse.json({
    users: users.map((user) => ({
      id: user._id.toString(),
      firstName: user.firstName,
      lastName: user.lastName,
      mobileNumber: user.mobileNumber,
      instagramHandle: user.earnInstagramHandle ?? null,
      verificationStatus: user.earnVerificationStatus,
    })),
  });
}
