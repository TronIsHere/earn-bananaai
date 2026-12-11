import "server-only";
import mongoose, { Schema, type Model, type Types } from "mongoose";
import {
  REFERRAL_EVENT_TYPES,
  type ReferralEventType,
} from "@/lib/creator-code";

/**
 * One row per thing a creator code caused: a tracking-link click here, or a
 * signup / first generation / purchase reported by BananaAI. `dedupKey` is
 * unique, so a retried report or a refreshed link never counts twice.
 */
export interface IEarnReferralEvent {
  creatorId: Types.ObjectId;
  code: string;
  type: ReferralEventType;
  dedupKey: string;
  /** BananaAI's own id for the new user. Opaque here; never a phone number. */
  externalUserId: string | null;
  /** Purchases only. */
  amountToman: number;
  dayKey: string;
  createdAt: Date;
}

const EarnReferralEventSchema = new Schema<IEarnReferralEvent>(
  {
    creatorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    type: {
      type: String,
      enum: REFERRAL_EVENT_TYPES,
      required: true,
    },
    dedupKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    externalUserId: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },
    amountToman: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    dayKey: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

EarnReferralEventSchema.index({ dedupKey: 1 }, { unique: true });
EarnReferralEventSchema.index({ creatorId: 1, type: 1 });
EarnReferralEventSchema.index({ createdAt: -1 });

const EarnReferralEvent: Model<IEarnReferralEvent> =
  mongoose.models.EarnReferralEvent ||
  mongoose.model<IEarnReferralEvent>(
    "EarnReferralEvent",
    EarnReferralEventSchema
  );

export default EarnReferralEvent;
