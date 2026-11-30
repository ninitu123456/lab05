import { app } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { startMessageStream } from './changeStream.js';

const PORT = Number(process.env.PORT) || 5000;
const { MONGODB_URI } = process.env;

if (!MONGODB_URI) {
  console.error('[boot] MONGODB_URI is missing. Copy server/.env.example → server/.env');
  process.exit(1);
}

// Top-level await (ESM): fail fast if DB is unreachable — no half-alive server
try {
  await connectDB(MONGODB_URI);
} catch (err) {
  console.error('[boot] cannot reach MongoDB:', err.message);
  process.exit(1);
}

// Change Stream starts only AFTER the DB connection is up
const stopMessageStream = startMessageStream();
const server = app.listen(PORT, () => console.log(`[http] listening on http://localhost:${PORT}`));

// Graceful shutdown: stop HTTP → close change stream cursor → close DB pool
async function shutdown(signal) {
  console.log(`[boot] ${signal} received, shutting down…`);
  server.close();
  await stopMessageStream();
  await disconnectDB();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);