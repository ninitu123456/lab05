import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const appealSignatureSchema = new Schema(
  {
    reelId: { type: Schema.Types.ObjectId, ref: 'Reel', required: true },
    voterHash: { type: String, required: true, match: /^[a-f0-9]{64}$/ }, // SHA-256 hex, never the raw uid
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Slide 30 contract: one signature per voter per reel, enforced by MongoDB itself
appealSignatureSchema.index({ reelId: 1, voterHash: 1 }, { unique: true });

export const AppealSignature = model('AppealSignature', appealSignatureSchema);