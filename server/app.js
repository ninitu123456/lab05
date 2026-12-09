import express from 'express';
import mongoose from 'mongoose';
import { reelsRouter } from './routes/reels.js';
import { chatRouter } from './routes/chat.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { rateLimit } from './middleware/rateLimit.js';
import { corsAllowlist } from './middleware/corsAllowlist.js';

// App is exported separately from listen() → testable without opening a port
export const app = express();

app.disable('x-powered-by');

// Behind a hosting proxy (Railway/Render), trust the first hop so req.ip = real client IP (rate limit)
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);

// Homework 3: cross-origin calls from the deployed frontend only (dev uses the Vite proxy → same origin)
app.use(corsAllowlist((process.env.CORS_ORIGINS ?? '').split(',')));

app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    db: mongoose.connection.readyState === 1 ? 'up' : 'down',
    uptimeSec: Math.round(process.uptime()),
  });
});

// Homework 2: 100 read requests / minute per client on the versioned API
app.use('/api/v2', rateLimit({ max: Number(process.env.RATE_LIMIT_MAX) || 100 }));

// Versioned resource mounts
app.use('/api/v2/reels', reelsRouter);
app.use('/api/v2/chat', chatRouter);

// Order matters: 404 after all routes, error handler LAST
app.use(notFound);
app.use(errorHandler);