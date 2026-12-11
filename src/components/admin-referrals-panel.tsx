"use client";

import { useCallback, useEffect, useState } from "react";
import { Ticket } from "lucide-react";
import {
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminPageHeader,
  AdminPerson,
  AdminRefreshButton,
  adminCard,
} from "@/components/admin-ui";
import { CopyButton } from "@/components/copy-button";
import type { AdminReferralsJson } from "@/lib/creator-code";
import { cn, formatToman, formatTomanCompact } from "@/lib/utils";

/** Toman paid to creators per signup they brought; null without signups. */
function costPerSignup(earnedToman: number, signups: number): number | null {
  if (signups <= 0) return null;
  return Math.round(earnedToman / signups);
}

/**
 * What each creator code brought in: link clicks counted here, plus the
 * signups, first generations and purchases BananaAI reports back.
 */
export function AdminReferralsPanel() {
  const [data, setData] = useState<AdminReferralsJson | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/earn/referrals");
      const json = (await res.json()) as AdminReferralsJson & { error?: string };
      if (!res.ok) {
        setError(json.error || "بارگذاری آمار کدها ناموفق بود");
        return;
      }
      setData(json);
    } catch {
      setError("بارگذاری آمار کدها ناموفق بود");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const totals = data?.totals;
  const totalCost = totals
    ? costPerSignup(totals.earnedToman, totals.signups)
    : null;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        icon={Ticket}
        title="کد سازنده‌ها"
        description="هر سازنده چند کلیک، ثبت‌نام و خرید برای BananaAI آورده است."
        actions={<AdminRefreshButton onClick={() => void load()} loading={loading} />}
        guide="کلیک‌ها از لینک اختصاصی سازنده شمرده می‌شوند (هر بازدیدکننده روزی یک‌بار). ثبت‌نام، اولین ساخت و خرید را خود BananaAI گزارش می‌کند. هزینه هر ثبت‌نام یعنی کل پاداشی که سازنده گرفته تقسیم بر ثبت‌نام‌هایی که آورده."
      />

      {loading && !data ? (
        <AdminLoading />
      ) : error && !data ? (
        <AdminError message={error} onRetry={() => void load()} />
      ) : !data || data.rows.length === 0 ? (
        <AdminEmpty
          icon={Ticket}
          title="هنوز کدی صادر نشده"
          hint="با تأیید پیج، هر سازنده کد اختصاصی می‌گیرد."
        />
      ) : (
        <>
          {error && <AdminError message={error} onRetry={() => void load()} />}

          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile label="کلیک روی لینک‌ها" value={formatToman(data.totals.clicks)} />
            <Tile
              label="ثبت‌نام"
              value={formatToman(data.totals.signups)}
              hint={`${formatToman(data.totals.firstGenerations)} اولین ساخت`}
              highlight
            />
            <Tile
              label="خرید"
              value={formatToman(data.totals.purchases)}
              hint={
                data.totals.purchaseToman > 0
                  ? `${formatTomanCompact(data.totals.purchaseToman)} تومان`
                  : undefined
              }
            />
            <Tile
              label="هزینه هر ثبت‌نام"
              value={totalCost == null ? "نامشخص" : formatToman(totalCost)}
              hint={totalCost == null ? "هنوز ثبت‌نامی نیامده" : "تومان"}
            />
          </section>

          <div className={cn(adminCard, "overflow-x-auto")}>
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-white/8 text-right text-[11px] font-medium text-white/40">
                  <th scope="col" className="px-4 py-3 font-medium">سازنده</th>
                  <th scope="col" className="px-3 py-3 font-medium">کد</th>
                  <th scope="col" className="px-3 py-3 font-medium">کلیک</th>
                  <th scope="col" className="px-3 py-3 font-medium">ثبت‌نام</th>
                  <th scope="col" className="px-3 py-3 font-medium">اولین ساخت</th>
                  <th scope="col" className="px-3 py-3 font-medium">خرید</th>
                  <th scope="col" className="px-3 py-3 font-medium">پاداش گرفته</th>
                  <th scope="col" className="px-4 py-3 font-medium">هزینه هر ثبت‌نام</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {data.rows.map((row) => {
                  const cost = costPerSignup(row.earnedToman, row.signups);
                  return (
                    <tr key={row.userId} className="tabular-nums text-white/80">
                      <td className="px-4 py-3">
                        <AdminPerson
                          firstName={row.firstName}
                          lastName={row.lastName}
                          meta={
                            row.instagramHandle ? (
                              <span dir="ltr">@{row.instagramHandle}</span>
                            ) : undefined
                          }
                        />
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex items-center gap-2">
                          <span dir="ltr" className="font-mono font-semibold tracking-widest text-brand">
                            {row.code}
                          </span>
                          <CopyButton text={row.code} />
                        </span>
                      </td>
                      <td className="px-3 py-3">{formatToman(row.clicks)}</td>
                      <td className="px-3 py-3 font-semibold text-white">
                        {formatToman(row.signups)}
                      </td>
                      <td className="px-3 py-3">{formatToman(row.firstGenerations)}</td>
                      <td className="px-3 py-3">
                        {formatToman(row.purchases)}
                        {row.purchaseToman > 0 && (
                          <div className="text-[11px] text-white/40">
                            {formatTomanCompact(row.purchaseToman)} تومان
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3">{formatToman(row.earnedToman)}</td>
                      <td className="px-4 py-3 text-white/60">
                        {cost == null ? "نامشخص" : formatToman(cost)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Tile({
  label,
  value,
  hint,
  highlight,
}: {
  label: string;
  value: string;
  hint?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        adminCard,
        "px-4 py-3.5",
        highlight && "border-brand/30 bg-brand/[0.06]"
      )}
    >
      <div className="text-xs text-white/45">{label}</div>
      <div
        className={cn(
          "mt-1 text-2xl font-extrabold tabular-nums",
          highlight ? "text-brand" : "text-white"
        )}
      >
        {value}
      </div>
      {hint && <div className="mt-0.5 text-[11px] text-white/40">{hint}</div>}
    </div>
  );
}
