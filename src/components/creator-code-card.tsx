"use client";

import { useEffect, useState } from "react";
import { Link2, MousePointerClick, Sparkles, Ticket, UserPlus } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { brandGlassCard } from "@/lib/brand";
import {
  creatorLinkPath,
  type CreatorReferralStats,
} from "@/lib/creator-code";
import { cn, formatToman } from "@/lib/utils";

type ReferralsResponse = {
  code?: string | null;
  stats?: CreatorReferralStats | null;
  /** False until BananaAI reports signups back; then only clicks are known. */
  signupTracking?: boolean;
};

/**
 * The creator's personal code and tracking link, with what they brought in.
 * Renders nothing until the Instagram page is verified (no code before that).
 */
export function CreatorCodeCard({ className }: { className?: string }) {
  const [data, setData] = useState<ReferralsResponse | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/user/earn/referrals");
        if (!res.ok) return;
        const json = (await res.json()) as ReferralsResponse;
        if (!cancelled) {
          setOrigin(window.location.origin);
          setData(json);
        }
      } catch {
        // The card is optional; stay hidden when the request fails.
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const code = data?.code;
  if (!code) return null;

  const link = `${origin}${creatorLinkPath(code)}`;
  const stats = data?.stats;
  const tiles = [
    {
      key: "clicks",
      icon: MousePointerClick,
      label: "کلیک روی لینک",
      value: stats?.clicks ?? 0,
    },
    ...(data?.signupTracking
      ? [
          {
            key: "signups",
            icon: UserPlus,
            label: "ثبت‌نام با کد تو",
            value: stats?.signups ?? 0,
          },
          {
            key: "generations",
            icon: Sparkles,
            label: "اولین ساخت",
            value: stats?.firstGenerations ?? 0,
          },
        ]
      : []),
  ];

  return (
    <section className={cn(brandGlassCard, "p-5 sm:p-6", className)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-md">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <span className="flex size-8 items-center justify-center rounded-xl bg-brand/12 text-brand">
              <Ticket className="size-4" />
            </span>
            کد اختصاصی تو
          </div>
          <p className="mt-2 text-sm leading-relaxed text-white/55">
            این کد را در کپشن و روی ویدیو بنویس و لینکش را در بیو یا استوری
            بگذار. هر کسی با آن وارد BananaAI شود به اسم تو ثبت می‌شود.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-brand/30 bg-brand/[0.07] px-4 py-3">
          <span
            dir="ltr"
            className="select-all font-mono text-2xl font-bold tracking-[0.2em] text-brand sm:text-3xl"
          >
            {code}
          </span>
          <CopyButton text={code}>کپی کد</CopyButton>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-white/8 bg-black/25 px-3 py-2.5">
        <Link2 className="size-4 shrink-0 text-white/35" aria-hidden />
        <span dir="ltr" className="min-w-0 flex-1 truncate text-left font-mono text-sm text-white/75">
          {link.replace(/^https?:\/\//, "")}
        </span>
        <CopyButton text={link}>کپی لینک</CopyButton>
      </div>

      <dl
        className={cn(
          "mt-4 grid gap-2",
          tiles.length > 1 ? "grid-cols-3" : "grid-cols-1"
        )}
      >
        {tiles.map((tile) => (
          <div
            key={tile.key}
            className="rounded-xl border border-white/8 bg-black/20 px-3 py-2.5"
          >
            <dt className="flex items-center gap-1.5 text-[11px] text-white/45">
              <tile.icon className="size-3.5" aria-hidden />
              {tile.label}
            </dt>
            <dd className="earn-money mt-1 text-xl text-white">
              {formatToman(tile.value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
