import { NextRequest, NextResponse } from "next/server";
import {
  Day7Error,
  getAdminSubmissionById,
  listAdminSubmissions,
} from "@/lib/earn-day7";
import { adminCreateEarnSubmission, SubmissionError } from "@/lib/earn-submissions";
import { withResolvedPostUrl } from "@/lib/instagram-share";
import { requireAdminSession } from "@/lib/session";
import { adminCreateSubmissionSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdminSession();
  if (access.error === "unauthorized") {
    return NextResponse.json({ error: "وارد شوید" }, { status: 401 });
  }
  if (access.error === "forbidden") {
    return NextResponse.json({ error: "دسترسی مجاز نیست" }, { status: 403 });
  }

  const status = request.nextUrl.searchParams.get("status");

  try {
    const submissions = await listAdminSubmissions(status);
    return NextResponse.json({ submissions });
  } catch (error) {
    if (error instanceof Day7Error) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.httpStatus }
      );
    }
    console.error("Error listing earn submissions:", error);
    return NextResponse.json({ error: "خطای داخلی سرور" }, { status: 500 });
  }
}

/** Admin adds a reel for a creator with the time it was posted. */
export async function POST(request: NextRequest) {
  const access = await requireAdminSession();
  if (access.error === "unauthorized") {
    return NextResponse.json({ error: "وارد شوید" }, { status: 401 });
  }
  if (access.error === "forbidden" || !access.session) {
    return NextResponse.json({ error: "دسترسی مجاز نیست" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = adminCreateSubmissionSchema.safeParse(
    await withResolvedPostUrl(body)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "اطلاعات نامعتبر است" },
      { status: 400 }
    );
  }

  try {
    const id = await adminCreateEarnSubmission({
      adminId: access.session.user.id,
      ...parsed.data,
    });
    const submission = await getAdminSubmissionById(id);
    return NextResponse.json({ submission }, { status: 201 });
  } catch (error) {
    if (error instanceof SubmissionError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.httpStatus }
      );
    }
    console.error("Error adding submission for user:", error);
    return NextResponse.json({ error: "خطای داخلی سرور" }, { status: 500 });
  }
}
