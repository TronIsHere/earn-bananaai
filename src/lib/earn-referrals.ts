import "server-only";
import crypto from "crypto";
import mongoose, { type Types } from "mongoose";
import { tehranDayKey } from "@/lib/analytics";
import {
  CREATOR_REF_PARAM,
  EMPTY_REFERRAL_STATS,
  generateCreatorCode,
  normalizeCreatorCode,
  type AdminReferralRowJson,
  type AdminReferralsJson,
  type CreatorReferralStats,
  type ReferralEventType,
  type ReferralReportType,
} from "@/lib/creator-code";
import connectDB, { isMongoDuplicateKey } from "@/lib/mongodb";
import EarnReferralEvent from "@/models/earn-referral-event";
import User from "@/models/user";

const NO_CODE_FILTER = { $or: [{ earnCreatorCode: null }, { earnCreatorCode: "" }] };
const CODE_ATTEMPTS = 6;

/**
 * Returns the creator's code, issuing one if they are verified and have none.
 * Null for unverified users. Safe to call on every profile load.
 */
export async function ensureCreatorCode(
  userId: string | Types.ObjectId
): Promise<string | null> {
  await connectDB();
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt += 1) {
    try {
      const issued = await User.findOneAndUpdate(
        { _id: userId, earnVerificationStatus: "verified", ...NO_CODE_FILTER },
        { $set: { earnCreatorCode: generateCreatorCode() } },
        { returnDocument: "after", projection: { earnCreatorCode: 1 } }
      ).lean();
      if (issued) return issued.earnCreatorCode ?? null;
      break;
    } catch (error) {
      // Another creator already holds this code; draw again.
      if (!isMongoDuplicateKey(error)) throw error;
    }
  }
  const user = await User.findById(userId)
    .select("earnCreatorCode earnVerificationStatus")
    .lean();
  if (!user || user.earnVerificationStatus !== "verified") return null;
  return user.earnCreatorCode || null;
}

/** Issues codes to creators verified before codes existed. */
async function backfillCreatorCodes(limit = 500): Promise<void> {
  const missing = await User.find({
    earnVerificationStatus: "verified",
    ...NO_CODE_FILTER,
  })
    .select("_id")
    .limit(limit)
    .lean();
  for (const user of missing) {
    await ensureCreatorCode(user._id);
  }
}

async function findCreatorByCode(code: string) {
  return User.findOne({ earnCreatorCode: code, earnVerificationStatus: "verified" })
    .select("_id earnCreatorCode")
    .lean();
}

/**
 * Where a tracking link sends the visitor: `BANANAAI_SIGNUP_URL` with
 * `?ref=CODE`. Null when the env var is missing or not an http(s) URL.
 */
export function referralDestination(code: string | null): string | null {
  const raw = process.env.BANANAAI_SIGNUP_URL?.trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (code) url.searchParams.set(CREATOR_REF_PARAM, code);
  return url.toString();
}

const PREVIEW_AGENT_RE =
  /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slurp|curl|wget|headless/i;

/** Link previews and crawlers open the link too; they are not people. */
export function isLikelyBot(userAgent: string | null): boolean {
  return !userAgent || PREVIEW_AGENT_RE.test(userAgent);
}

async function insertEvent(row: {
  creatorId: Types.ObjectId;
  code: string;
  type: ReferralEventType;
  dedupKey: string;
  externalUserId?: string | null;
  amountToman?: number;
}): Promise<boolean> {
  try {
    await EarnReferralEvent.create({
      ...row,
      externalUserId: row.externalUserId ?? null,
      amountToman: row.amountToman ?? 0,
      dayKey: tehranDayKey(),
    });
    return true;
  } catch (error) {
    if (isMongoDuplicateKey(error)) return false;
    throw error;
  }
}

/**
 * Counts a tracking-link click: one per visitor per code per day. Returns the
 * normalized code when it belongs to a verified creator, else null.
 */
export async function recordReferralClick(params: {
  rawCode: string;
  ipHash: string | null;
  userAgent: string | null;
}): Promise<{ code: string | null; recorded: boolean }> {
  const code = normalizeCreatorCode(params.rawCode);
  if (!code) return { code: null, recorded: false };
  await connectDB();
  const creator = await findCreatorByCode(code);
  if (!creator) return { code: null, recorded: false };
  if (isLikelyBot(params.userAgent)) return { code, recorded: false };

  const visitor = params.ipHash ?? crypto.randomUUID();
  const recorded = await insertEvent({
    creatorId: creator._id,
    code,
    type: "click",
    dedupKey: `click:${code}:${visitor}:${tehranDayKey()}`,
  });
  return { code, recorded };
}

export type ReferralReportResult =
  | { ok: true; recorded: boolean }
  | { ok: false; reason: "UNKNOWN_CODE" };

/**
 * Stores an event BananaAI reports. A new user belongs to the creator of their
 * signup row; later events follow that creator even if the code is left out.
 * Purchases are deduped by BananaAI's order id, the rest by its user id.
 */
export async function recordReferralReport(params: {
  type: ReferralReportType;
  code?: string | null;
  externalUserId: string;
  externalOrderId?: string | null;
  amountToman?: number;
}): Promise<ReferralReportResult> {
  await connectDB();
  const { type, externalUserId } = params;

  let creator: { _id: Types.ObjectId; code: string } | null = null;
  if (type !== "signup") {
    const signup = await EarnReferralEvent.findOne({
      dedupKey: `signup:${externalUserId}`,
    })
      .select("creatorId code")
      .lean();
    if (signup) creator = { _id: signup.creatorId, code: signup.code };
  }
  if (!creator) {
    const code = normalizeCreatorCode(params.code);
    const found = code ? await findCreatorByCode(code) : null;
    if (!found || !code) return { ok: false, reason: "UNKNOWN_CODE" };
    creator = { _id: found._id, code };
  }

  const dedupKey =
    type === "purchase"
      ? `purchase:${params.externalOrderId}`
      : `${type}:${externalUserId}`;
  const recorded = await insertEvent({
    creatorId: creator._id,
    code: creator.code,
    type,
    dedupKey,
    externalUserId,
    amountToman: type === "purchase" ? Math.max(0, params.amountToman ?? 0) : 0,
  });
  return { ok: true, recorded };
}

/** Constant-time check of the shared secret BananaAI sends as a bearer token. */
export function isValidAttributionSecret(header: string | null): boolean {
  const secret = process.env.EARN_ATTRIBUTION_SECRET?.trim();
  if (!secret || !header) return false;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return false;
  const digest = (value: string) =>
    crypto.createHash("sha256").update(value).digest();
  return crypto.timingSafeEqual(digest(match[1]), digest(secret));
}

export function isAttributionConfigured(): boolean {
  return Boolean(process.env.EARN_ATTRIBUTION_SECRET?.trim());
}

type StatsRow = {
  _id: { creatorId: Types.ObjectId; type: ReferralEventType };
  count: number;
  amountToman: number;
};

function foldStats(rows: StatsRow[]): Map<string, CreatorReferralStats> {
  const byCreator = new Map<string, CreatorReferralStats>();
  for (const row of rows) {
    const key = row._id.creatorId.toString();
    const stats = byCreator.get(key) ?? { ...EMPTY_REFERRAL_STATS };
    if (row._id.type === "click") stats.clicks = row.count;
    else if (row._id.type === "signup") stats.signups = row.count;
    else if (row._id.type === "first_generation") stats.firstGenerations = row.count;
    else if (row._id.type === "purchase") {
      stats.purchases = row.count;
      stats.purchaseToman = row.amountToman;
    }
    byCreator.set(key, stats);
  }
  return byCreator;
}

async function aggregateStats(
  match: Record<string, unknown>
): Promise<Map<string, CreatorReferralStats>> {
  const rows = await EarnReferralEvent.aggregate<StatsRow>([
    { $match: match },
    {
      $group: {
        _id: { creatorId: "$creatorId", type: "$type" },
        count: { $sum: 1 },
        amountToman: { $sum: "$amountToman" },
      },
    },
  ]);
  return foldStats(rows);
}

export async function getCreatorReferralStats(
  userId: string | Types.ObjectId
): Promise<CreatorReferralStats> {
  await connectDB();
  const creatorId = new mongoose.Types.ObjectId(userId.toString());
  const stats = await aggregateStats({ creatorId });
  return stats.get(creatorId.toString()) ?? { ...EMPTY_REFERRAL_STATS };
}

/** Every creator with a code, best performers first. */
export async function listAdminReferrals(): Promise<AdminReferralsJson> {
  await connectDB();
  await backfillCreatorCodes();
  const [creators, stats] = await Promise.all([
    User.find({ earnCreatorCode: { $type: "string", $gt: "" } })
      .select(
        "firstName lastName earnInstagramHandle earnCreatorCode earnWalletLifetimeEarned"
      )
      .lean(),
    aggregateStats({}),
  ]);

  const rows: AdminReferralRowJson[] = creators.map((user) => ({
    userId: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    instagramHandle: user.earnInstagramHandle ?? null,
    code: user.earnCreatorCode ?? "",
    earnedToman: user.earnWalletLifetimeEarned ?? 0,
    ...(stats.get(user._id.toString()) ?? EMPTY_REFERRAL_STATS),
  }));
  rows.sort(
    (a, b) =>
      b.signups - a.signups ||
      b.clicks - a.clicks ||
      b.earnedToman - a.earnedToman
  );

  const totals = rows.reduce(
    (sum, row) => ({
      clicks: sum.clicks + row.clicks,
      signups: sum.signups + row.signups,
      firstGenerations: sum.firstGenerations + row.firstGenerations,
      purchases: sum.purchases + row.purchases,
      purchaseToman: sum.purchaseToman + row.purchaseToman,
      earnedToman: sum.earnedToman + row.earnedToman,
      creators: sum.creators + 1,
    }),
    { ...EMPTY_REFERRAL_STATS, earnedToman: 0, creators: 0 }
  );

  return { totals, rows };
}
