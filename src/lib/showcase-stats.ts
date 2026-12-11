import type { ShowcaseReelJson } from "@/lib/earn-submissions-types";

/*
 * Pure helpers over featured winning reels. Kept out of the "use client"
 * gallery component so server components (the landing page) can call them.
 */

/** A winning reel with the campaign it was made for (landing wall). */
export type WinnerReel = ShowcaseReelJson & { campaignTitle?: string };

/** The reel that earned the most, or null when there are none. */
export function topShowcaseReel<T extends ShowcaseReelJson>(
  reels: readonly T[] | undefined
): T | null {
  let top: T | null = null;
  for (const reel of reels ?? []) {
    if (!top || reel.earnedToman > top.earnedToman) top = reel;
  }
  return top;
}

export function topShowcaseEarning(reels: readonly ShowcaseReelJson[] | undefined) {
  return topShowcaseReel(reels)?.earnedToman ?? 0;
}

export type ShowcaseTotals = {
  count: number;
  totalEarnedToman: number;
  totalViews: number;
  topEarnedToman: number;
};

export function showcaseTotals(reels: readonly ShowcaseReelJson[] | undefined): ShowcaseTotals {
  const list = reels ?? [];
  return {
    count: list.length,
    totalEarnedToman: list.reduce((sum, reel) => sum + reel.earnedToman, 0),
    totalViews: list.reduce((sum, reel) => sum + reel.views, 0),
    topEarnedToman: topShowcaseEarning(list),
  };
}
