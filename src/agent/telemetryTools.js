import { apiUrl } from '../config/api.js';
import { badgeFor } from '../utils/telemetry.js';

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const stdDev = (xs) => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};

/** GET /api/v2/reels/:id/telemetry → compact metrics an agent can reason about */
export async function fetchTelemetry(reelId) {
  const res = await fetch(apiUrl(`/api/v2/reels/${reelId}/telemetry`), { headers: { Accept: 'application/json' } });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);

  const { summary, samples } = body;
  const recoil = samples.map((s) => s.recoilDeg);
  const desync = samples.map((s) => Math.abs(s.desyncMs));
  const frameDelta = samples.map((s) => s.frameDeltaMs);

  return {
    reelId: body.reelId,
    title: body.title,
    player: body.player,
    synthetic: body.synthetic === true, // always surfaced so the agent never presents demo data as real
    fpsStability: { fps: summary.fps, badge: badgeFor(summary.fps), frameJitterMs: round(stdDev(frameDelta)) },
    verticalRecoil: { avgDeg: round(mean(recoil)), peakDeg: round(Math.max(...recoil)) },
    desync: { avgMs: round(mean(desync), 1), maxMs: round(Math.max(...desync), 1) },
    sampleCount: samples.length,
  };
}