import mongoose from 'mongoose';
import { Reel } from '../models/Reel.js';
import { AppealSignature } from '../models/AppealSignature.js';
import { voterHashFor } from '../utils/voterHash.js';
import { HttpError } from '../utils/HttpError.js';

/**
 * POST /api/v2/reels/:id/signatures (Slide 30)
 * 1. insert AppealSignature  2. atomic $inc  — inside ONE transaction (replica set rs0)
 * 3. duplicate (E11000) → 409, counter untouched.
 */
export async function signReel(req, res) {
  const reelId = req.params.id;
  const voterHash = voterHashFor(req.user.uid);
  const session = await mongoose.startSession();
  try {
    let updated = null;
    await session.withTransaction(async () => {
      await AppealSignature.create([{ reelId, voterHash }], { session });
      updated = await Reel.findByIdAndUpdate(
        reelId,
        { $inc: { endorsements: 1 } },
        { new: true, runValidators: true, projection: { __v: 0 }, session },
      ).lean();
      if (!updated) throw new HttpError(404, 'Reel not found'); // aborts → signature rolled back
    });
    res.status(201).json(updated);
  } catch (err) {
    if (err?.code === 11000) {
      const reel = await Reel.findById(reelId).select('endorsements').lean();
      return res.status(409).json({ error: 'Already signed', endorsements: reel?.endorsements ?? null });
    }
    throw err; // Express 5 → central errorHandler
  } finally {
    await session.endSession();
  }
}