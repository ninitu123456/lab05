import { apiUrl } from '../config/api.js';

const MAX_TEXT = 1000;

/** Builds the draft text from validated input + the reel record. Pure staging data — nothing is posted. */
export async function buildAppealDraft(reelId, verifiedData) {
  const res = await fetch(apiUrl(`/api/v2/reels/${reelId}`), { headers: { Accept: 'application/json' } });
  const reel = await res.json().catch(() => null);
  if (!res.ok) throw new Error(reel?.error ?? `HTTP ${res.status}`);

  const lines = [
    `Community appeal — ${reel.player} (${reel.title})`,
    verifiedData.summary,
    ...verifiedData.points.map((p) => `• ${p}`),
    'Note: dashboard telemetry is synthetic demo data; this appeal asks for a proportionality review only.',
  ];

  return {
    id: crypto.randomUUID(),
    reelId: reel._id,
    player: reel.player,
    title: `Appeal draft for ${reel.player}`,
    text: lines.join('\n').slice(0, MAX_TEXT),
    stagedAt: new Date().toISOString(),
  };
}