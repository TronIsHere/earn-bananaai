import type { ShowcaseReelJson } from "@/lib/earn-submissions-types";

export type Platform = "instagram";

export type CampaignStatus = "draft" | "active" | "paused" | "ended";

export type SubmissionStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "changes_requested"
  | "bonus_pending"
  | "finalized";

export interface ViewBonusTier {
  minViews: number;
  bonusToman: number;
}

export interface PromptPackItem {
  title: string;
  prompt: string;
}

export interface Campaign {
  id: string;
  title: string;
  brief: string;
  platform: Platform;
  requirementsChecklist: string[];
  requiredHashtags: string[];
  requiredMentions: string[];
  viewBonusTiers: ViewBonusTier[];
  maxPayoutPerVideoToman: number;
  maxSubmissionsPerUser: number;
  totalBudgetToman: number;
  spentBudgetToman: number;
  deadline: string | null;
  /** Until this time only early-access creator levels can join. */
  earlyAccessUntil?: string | null;
  status: CampaignStatus;
  createdAt: string;
  trending?: boolean;
  /** BananaAI tool link; `{prompt}` is replaced by the chosen prompt. */
  toolUrl?: string | null;
  promptPack?: PromptPackItem[];
  /** Featured winning reels, newest first. */
  showcase?: ShowcaseReelJson[];
}

export interface Submission {
  id: string;
  campaignId: string;
  campaignTitle: string;
  platform: Platform;
  postUrl: string;
  proofScreenshotUrl?: string;
  status: SubmissionStatus;
  basePayoutToman: number;
  bonusToman: number;
  views: number;
  reviewerNote?: string | null;
  createdAt: string;
}

export interface BillingEntry {
  id: string;
  type: "earn" | "payout" | "bonus";
  title: string;
  amount: number;
  status: "paid" | "pending" | "rejected";
  createdAt: string;
}

export interface Wallet {
  available: number;
  lifetimeEarned: number;
  lifetimePaidOut: number;
}

export interface Profile {
  id?: string;
  firstName: string;
  lastName: string;
  mobileNumber: string;
  instagramHandle: string | null;
  youtubeHandle: string | null;
  instagramStatus: "none" | "pending" | "verified" | "rejected";
  youtubeStatus: "none" | "pending" | "verified" | "rejected";
  verificationCode: string;
  /** Personal referral code; null until the Instagram page is verified. */
  creatorCode: string | null;
  verificationNote: string | null;
  verificationRequestedAt: string | null;
  bankSheba: string | null;
  bankAccountHolder: string | null;
  /** Admin-marked: may ask for an SMS when a new campaign opens. */
  campaignSmsEligible: boolean;
  campaignSmsOptIn: boolean;
}
