import { Router } from 'express';
import { Reel } from '../models/Reel.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import { verifyFirebaseToken } from '../middleware/verifyFirebaseToken.js';
import { signReel } from './signatures.js';
import { buildTelemetrySeries } from '../utils/telemetrySeries.js';

export const reelsRouter = Router();

reelsRouter.param('id', validateObjectId);

reelsRouter.get('/', async (req, res) => {
  const reels = await Reel.find().sort({ createdAt: -1, _id: 1 }).select('-__v').lean();
  res.json(reels);
});

reelsRouter.get('/:id', async (req, res) => {
  const reel = await Reel.findById(req.params.id).select('-__v').lean();
  if (!reel) return res.status(404).json({ error: 'Reel not found' });
  res.json(reel);
});

// Homework 2: sub-second recoil / desync / frame-delta series (synthetic, derived from HUD)
reelsRouter.get('/:id/telemetry', async (req, res) => {
  const reel = await Reel.findById(req.params.id).select('title player hud').lean();
  if (!reel) return res.status(404).json({ error: 'Reel not found' });
  res.json({ reelId: reel._id, title: reel.title, player: reel.player, ...buildTelemetrySeries(reel.hud) });
});

// Exercise 1.2: anonymous atomic counter (kept for the concurrency stress test)
reelsRouter.patch('/:id/endorse', async (req, res) => {
  const updated = await Reel.findByIdAndUpdate(
    req.params.id,
    { $inc: { endorsements: 1 } },
    { new: true, runValidators: true, projection: { __v: 0 } },
  ).lean();
  if (!updated) return res.status(404).json({ error: 'Reel not found' });
  res.json(updated);
});

// Homework 1: authenticated, idempotent appeal signature (1 per user per reel)
reelsRouter.post('/:id/signatures', verifyFirebaseToken, signReel);