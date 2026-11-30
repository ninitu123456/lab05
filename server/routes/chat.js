import { Router } from 'express';
import { Message, CHAT_ROOMS } from '../models/Message.js';
import { verifyFirebaseToken } from '../middleware/verifyFirebaseToken.js';
import { HttpError } from '../utils/HttpError.js';

export const chatRouter = Router();

chatRouter.param('roomId', (req, res, next, roomId) => {
  if (!CHAT_ROOMS.includes(roomId)) return next(new HttpError(404, `Unknown room: ${roomId}`));
  next();
});

// GET /api/v2/chat/:roomId/messages?limit=50 — public history, oldest → newest
chatRouter.get('/:roomId/messages', async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
  const latest = await Message.find({ roomId: req.params.roomId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .select('-__v')
    .lean();
  res.json(latest.reverse());
});

// POST /api/v2/chat/:roomId/messages — token-verified write.
// Only INSERTS; the Change Stream (Step 2) broadcasts it → every client, sender included.
chatRouter.post('/:roomId/messages', verifyFirebaseToken, async (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text : '';
  const doc = await Message.create({
    roomId: req.params.roomId,
    senderUid: req.user.uid,
    senderName: req.user.name ?? `Guest-${req.user.uid.slice(0, 5)}`,
    role: 'supporter',
    text,
  });
  res.status(201).json({ _id: doc._id, createdAt: doc.createdAt });
});