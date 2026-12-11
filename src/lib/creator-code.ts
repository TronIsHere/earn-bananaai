/**
 * Creator codes: one short personal code per verified creator. Viewers type it
 * at BananaAI signup, or arrive through the creator's tracking link
 * (`/r/CODE`), so new users can be traced back to the creator who brought them.
 * Client-safe: no Mongoose here.
 */

/** No I, O, 0 or 1, so a code read off a reel is hard to mistype. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const CREATOR_CODE_LENGTH = 6;
export const CREATOR_CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

/** Query parameter the tracking link adds to the BananaAI signup URL. */
export const CREATOR_REF_PARAM = "ref";

export function generateCreatorCode(): string {
  const bytes = new Uint8Array(CREATOR_CODE_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

/** Uppercases and strips spaces, dashes and other noise. Null when not a code. */
export function normalizeCreatorCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return CREATOR_CODE_RE.test(code) ? code : null;
}

/** Path of the tracking link on this app. */
export function creatorLinkPath(code: string): string {
  return `/r/${code}`;
}

/** Events BananaAI reports back for a creator code. */
export const REFERRAL_REPORT_TYPES = [
  "signup",
  "first_generation",
  "purchase",
] as const;
export type ReferralReportType = (typeof REFERRAL_REPORT_TYPES)[number];

export const REFERRAL_EVENT_TYPES = ["click", ...REFERRAL_REPORT_TYPES] as const;
export type ReferralEventType = (typeof REFERRAL_EVENT_TYPES)[number];

export interface CreatorReferralStats {
  clicks: number;
  signups: number;
  firstGenerations: number;
  purchases: number;
  purchaseToman: number;
}

export const EMPTY_REFERRAL_STATS: CreatorReferralStats = {
  clicks: 0,
  signups: 0,
  firstGenerations: 0,
  purchases: 0,
  purchaseToman: 0,
};

export interface AdminReferralRowJson extends CreatorReferralStats {
  userId: string;
  firstName: string;
  lastName: string;
  instagramHandle: string | null;
  code: string;
  /** Lifetime Toman credited to this creator's wallet. */
  earnedToman: number;
}

export interface AdminReferralsJson {
  totals: CreatorReferralStats & { earnedToman: number; creators: number };
  rows: AdminReferralRowJson[];
}
