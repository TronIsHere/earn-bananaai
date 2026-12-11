import { getServerSession } from "next-auth/next";
import { DashboardHome } from "./dashboard-home";
import {
  LandingPage,
  type LandingCampaignTeaser,
} from "@/components/landing-page";
import { authOptions } from "@/lib/auth-config";
import { listPublicCampaigns } from "@/lib/earn-campaigns";
import { showcaseTotals, type WinnerReel } from "@/lib/showcase-stats";

/** Most reels on the landing winners wall. */
const LANDING_WINNERS = 8;

export default async function HomePage() {
  const session = await getServerSession(authOptions);

  if (session?.user?.id) {
    return <DashboardHome />;
  }

  let campaigns: LandingCampaignTeaser[] = [];
  let winners: WinnerReel[] = [];

  try {
    const open = await listPublicCampaigns();
    campaigns = open.slice(0, 2).map((campaign) => {
      const totals = showcaseTotals(campaign.showcase);
      return {
        id: campaign.id,
        title: campaign.title,
        maxPayoutPerVideoToman: campaign.maxPayoutPerVideoToman,
        trending: campaign.trending,
        winnerCount: totals.count,
        topEarnedToman: totals.topEarnedToman,
        winnerViews: totals.totalViews,
      };
    });
    winners = open
      .flatMap((campaign) =>
        (campaign.showcase ?? []).map((reel) => ({
          ...reel,
          campaignTitle: campaign.title,
        }))
      )
      .sort((a, b) => b.earnedToman - a.earnedToman)
      .slice(0, LANDING_WINNERS);
  } catch {
    campaigns = [];
    winners = [];
  }

  return <LandingPage campaigns={campaigns} winners={winners} />;
}
