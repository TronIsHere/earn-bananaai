"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarClock, ImagePlus, Plus, Search, X } from "lucide-react";
import {
  AdminPerson,
  AdminPill,
  AdminSegmented,
  AdminSpinnerIcon,
  adminBtn,
  adminCard,
  adminField,
} from "@/components/admin-ui";
import { useNow } from "@/components/review-sla";
import { day7InsightsOpensAt, type EarnCampaignStatus } from "@/lib/earn";
import type { AdminSubmissionJson } from "@/lib/earn-submissions-types";
import { formFocus } from "@/lib/brand";
import {
  prepareProofImage,
  readJsonResponse,
  uploadProofImage,
} from "@/lib/proof-upload";
import { cn, formatDateTime } from "@/lib/utils";
import {
  instagramShareUrl,
  INSTAGRAM_POST_URL_ERROR,
  normalizeInstagramPostUrl,
} from "@/lib/validations";

type FoundUser = {
  id: string;
  firstName: string;
  lastName: string;
  mobileNumber: string;
  instagramHandle: string | null;
  verificationStatus: string;
};

type CampaignOption = { id: string; title: string; status: EarnCampaignStatus };

type AddStatus = "approved" | "pending";

const CAMPAIGN_STATUS_LABEL: Record<EarnCampaignStatus, string> = {
  active: "فعال",
  paused: "متوقف",
  ended: "پایان‌یافته",
  draft: "پیش‌نویس",
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** "YYYY-MM-DDTHH:mm" in the browser's local time, for datetime-local. */
function toLocalInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

/**
 * Admin form to add a reel for a creator (they sent the link by DM, or their
 * upload kept failing) and set when it was really posted. That time drives
 * the day-7 insights window.
 */
export function AdminAddSubmission({
  onCreated,
  onClose,
}: {
  onCreated: (submission: AdminSubmissionJson, status: AddStatus) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FoundUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [user, setUser] = useState<FoundUser | null>(null);

  const [campaigns, setCampaigns] = useState<CampaignOption[]>([]);
  const [campaignId, setCampaignId] = useState("");
  const [postUrl, setPostUrl] = useState("");
  const [submittedAt, setSubmittedAt] = useState(() => toLocalInput(new Date()));
  const [status, setStatus] = useState<AddStatus>("approved");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = useNow(30_000);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/admin/earn/campaigns");
        const data = await readJsonResponse<{ campaigns: CampaignOption[] }>(res);
        if (cancelled) return;
        const order: EarnCampaignStatus[] = ["active", "paused", "ended", "draft"];
        const list = (data.campaigns ?? [])
          .map(({ id, title, status }) => ({ id, title, status }))
          .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
        setCampaigns(list);
        setCampaignId((current) => current || list[0]?.id || "");
      } catch {
        if (!cancelled) setError("بارگذاری کمپین‌ها ناموفق بود");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (user) return;
    const q = query.trim();
    if (q.length < 2) {
      const timer = window.setTimeout(() => setResults([]), 0);
      return () => window.clearTimeout(timer);
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/admin/earn/users?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        const data = await readJsonResponse<{ users: FoundUser[] }>(res);
        setResults(data.users ?? []);
      } catch {
        // Aborted by the next keystroke.
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 300);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, user]);

  useEffect(() => {
    return () => {
      if (proofPreview) URL.revokeObjectURL(proofPreview);
    };
  }, [proofPreview]);

  const submittedDate = useMemo(() => {
    const date = new Date(submittedAt);
    return Number.isNaN(date.getTime()) ? null : date;
  }, [submittedAt]);
  const day7Opens = submittedDate ? day7InsightsOpensAt(submittedDate) : null;
  const inFuture = submittedDate
    ? submittedDate.getTime() > now.getTime() + 5 * 60 * 1000
    : false;

  const setDaysAgo = (days: number) => {
    const target = new Date();
    target.setTime(target.getTime() - days * DAY_MS);
    setSubmittedAt(toLocalInput(target));
  };

  const pickFile = async (file: File | null) => {
    if (proofPreview) URL.revokeObjectURL(proofPreview);
    setProofFile(null);
    setProofPreview(null);
    if (!file) return;
    const prepared = await prepareProofImage(file);
    if ("error" in prepared) {
      setError(prepared.error);
      return;
    }
    setError(null);
    setProofFile(prepared.file);
    setProofPreview(URL.createObjectURL(prepared.file));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!user) return setError("کاربر را انتخاب کنید.");
    if (!campaignId) return setError("کمپین را انتخاب کنید.");
    const url = normalizeInstagramPostUrl(postUrl) ?? instagramShareUrl(postUrl);
    if (!url) return setError(INSTAGRAM_POST_URL_ERROR);
    if (!submittedDate) return setError("زمان ارسال را انتخاب کنید.");
    if (inFuture) return setError("زمان ارسال نمی‌تواند در آینده باشد.");

    setSaving(true);
    try {
      let proofScreenshotUrl = "";
      if (proofFile) {
        const upload = await uploadProofImage(proofFile);
        if ("error" in upload) return setError(upload.error);
        proofScreenshotUrl = upload.url;
      }

      const res = await fetch("/api/admin/earn/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.id,
          campaignId,
          instagramPostUrl: url,
          proofScreenshotUrl,
          submittedAt: submittedDate.toISOString(),
          status,
        }),
      });
      const data = await readJsonResponse<{ submission: AdminSubmissionJson }>(res);
      if (!res.ok || !data.submission) {
        return setError(data.error || "افزودن ویدیو ناموفق بود");
      }
      onCreated(data.submission, status);
    } catch {
      setError("افزودن ویدیو ناموفق بود");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className={cn(adminCard, "space-y-4 border-brand/25 p-4 sm:p-5")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-white">افزودن ویدیو برای کاربر</h2>
          <p className="mt-0.5 text-xs text-white/45">
            وقتی سازنده نتوانسته خودش بفرستد. زمان انتشار را درست بزنید؛ اینسایت روز ۷ از همان زمان حساب می‌شود.
          </p>
        </div>
        <button type="button" onClick={onClose} className={adminBtn.small} aria-label="بستن">
          <X className="size-3.5" />
        </button>
      </div>

      {/* 1. User */}
      <div className="space-y-1.5">
        <span className="text-xs font-semibold text-white/55">۱. کاربر</span>
        {user ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/20 p-3">
            <AdminPerson
              firstName={user.firstName}
              lastName={user.lastName}
              badge={
                user.verificationStatus !== "verified" && (
                  <AdminPill tone="warn">اینستاگرام تأیید نشده</AdminPill>
                )
              }
              meta={
                <span dir="ltr">
                  {user.instagramHandle ? `@${user.instagramHandle} · ` : ""}
                  {user.mobileNumber}
                </span>
              }
            />
            <button
              type="button"
              onClick={() => {
                setUser(null);
                setResults([]);
              }}
              className={adminBtn.small}
            >
              تغییر
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-white/30" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="موبایل، آیدی اینستاگرام یا نام"
                aria-label="جستجوی کاربر"
                className={cn(adminField, formFocus, "pr-9")}
                autoFocus
              />
            </div>
            {searching && <p className="text-xs text-white/40">در حال جستجو...</p>}
            {!searching && query.trim().length >= 2 && results.length === 0 && (
              <p className="text-xs text-white/40">کاربری پیدا نشد.</p>
            )}
            {results.length > 0 && (
              <ul className="divide-y divide-white/6 overflow-hidden rounded-xl border border-white/10">
                {results.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      onClick={() => setUser(row)}
                      className="w-full px-3 py-2.5 text-right transition-colors hover:bg-white/[0.05]"
                    >
                      <AdminPerson
                        firstName={row.firstName}
                        lastName={row.lastName}
                        meta={
                          <span dir="ltr">
                            {row.instagramHandle ? `@${row.instagramHandle} · ` : ""}
                            {row.mobileNumber}
                          </span>
                        }
                      />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {/* 2. Campaign */}
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-white/55">۲. کمپین</span>
          <select
            value={campaignId}
            onChange={(event) => setCampaignId(event.target.value)}
            className={cn(adminField, formFocus)}
          >
            {campaigns.length === 0 && <option value="">کمپینی نیست</option>}
            {campaigns.map((campaign) => (
              <option key={campaign.id} value={campaign.id}>
                {campaign.title}
                {campaign.status !== "active" ? ` (${CAMPAIGN_STATUS_LABEL[campaign.status]})` : ""}
              </option>
            ))}
          </select>
        </label>

        {/* 3. Link */}
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-white/55">۳. لینک ریل</span>
          <input
            value={postUrl}
            onChange={(event) => setPostUrl(event.target.value)}
            placeholder="https://www.instagram.com/reel/..."
            dir="ltr"
            className={cn(adminField, formFocus, "text-left")}
          />
        </label>
      </div>

      {/* 4. Time */}
      <div className="space-y-1.5">
        <span className="text-xs font-semibold text-white/55">۴. زمان انتشار</span>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="datetime-local"
            value={submittedAt}
            max={toLocalInput(now)}
            onChange={(event) => setSubmittedAt(event.target.value)}
            dir="ltr"
            aria-label="زمان انتشار"
            className={cn(adminField, formFocus, "w-auto [color-scheme:dark]")}
          />
          {[
            { label: "الان", days: 0 },
            { label: "دیروز", days: 1 },
            { label: "۳ روز پیش", days: 3 },
            { label: "۷ روز پیش", days: 7 },
          ].map((preset) => (
            <button
              key={preset.days}
              type="button"
              onClick={() => setDaysAgo(preset.days)}
              className={adminBtn.small}
            >
              {preset.label}
            </button>
          ))}
        </div>
        {submittedDate && (
          <p className={cn("flex items-center gap-1.5 text-xs", inFuture ? "text-rose-300" : "text-white/45")}>
            <CalendarClock className="size-3.5 shrink-0" />
            {inFuture
              ? "زمان انتشار نمی‌تواند در آینده باشد."
              : `${formatDateTime(submittedDate.toISOString())} به وقت تهران · ${
                  day7Opens && day7Opens.getTime() <= now.getTime()
                    ? "اینسایت روز ۷ همین حالا باز است"
                    : `اینسایت روز ۷ از ${formatDateTime(day7Opens?.toISOString())} باز می‌شود`
                }`}
          </p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {/* 5. Status */}
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-white/55">۵. وضعیت</span>
          <AdminSegmented
            value={status}
            onChange={setStatus}
            options={[
              { id: "approved", label: "تأییدشده" },
              { id: "pending", label: "در صف بررسی" },
            ]}
          />
          <p className="text-[11px] text-white/40">
            {status === "approved"
              ? "مستقیم به بخش بازدید روز ۷ می‌رود."
              : "مثل بقیه ارسال‌ها در صف بررسی می‌آید."}
          </p>
        </div>

        {/* 6. Screenshot */}
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-white/55">۶. اسکرین‌شات (اختیاری)</span>
          <div className="flex flex-wrap items-center gap-3">
            <label className={cn(adminBtn.ghost, "cursor-pointer")}>
              <ImagePlus className="size-4" />
              {proofFile ? "تغییر عکس" : "انتخاب عکس"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  event.target.value = "";
                  void pickFile(file);
                }}
              />
            </label>
            {proofPreview && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={proofPreview}
                  alt="پیش‌نمایش اسکرین‌شات"
                  className="h-14 rounded-lg border border-white/10 object-contain"
                />
                <button type="button" onClick={() => void pickFile(null)} className={adminBtn.small}>
                  حذف
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {error && <p className="text-sm text-rose-300">{error}</p>}

      <div className="flex flex-wrap gap-2 border-t border-white/6 pt-4">
        <button type="submit" disabled={saving} className={adminBtn.primary}>
          <AdminSpinnerIcon busy={saving} icon={Plus} />
          افزودن ویدیو
        </button>
        <button type="button" onClick={onClose} className={adminBtn.ghost}>
          انصراف
        </button>
      </div>
    </form>
  );
}
