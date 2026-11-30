import Pusher from 'pusher';

/**
 * Exercise 2.1 verification helper: pushes N 'chat-message' events to one room,
 * so we can prove the browser keeps EXACTLY ONE WebSocket across 20+ messages.
 * Usage: npm run burst [-- <room> <count> <delayMs>]
 */
const { PUSHER_APP_ID, PUSHER_KEY, PUSHER_SECRET, PUSHER_CLUSTER } = process.env;
const ROOM = process.argv[2] ?? 'appeal';
const COUNT = Number(process.argv[3] ?? 25);
const DELAY_MS = Number(process.argv[4] ?? 200);

if (![PUSHER_APP_ID, PUSHER_KEY, PUSHER_SECRET, PUSHER_CLUSTER].every(Boolean)) {
  console.error('[burst] PUSHER_APP_ID / PUSHER_KEY / PUSHER_SECRET / PUSHER_CLUSTER missing in server/.env');
  process.exit(1);
}

const pusher = new Pusher({
  appId: PUSHER_APP_ID,
  key: PUSHER_KEY,
  secret: PUSHER_SECRET,
  cluster: PUSHER_CLUSTER,
  useTLS: true,
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const runId = Date.now().toString(36);

console.log(`[burst] sending ${COUNT} 'chat-message' events to room-${ROOM}…`);
for (let i = 1; i <= COUNT; i += 1) {
  await pusher.trigger(`room-${ROOM}`, 'chat-message', {
    _id: `burst-${runId}-${i}`,
    text: `Telemetry frame #${i} verified — handcam sync OK`,
    senderName: 'BurstBot',
    createdAt: new Date().toISOString(),
  });
  process.stdout.write(`\r[burst] ${i}/${COUNT}`);
  await sleep(DELAY_MS);
}
console.log('\n[burst] done');