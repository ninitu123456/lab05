import { useEffect } from 'react';
import { registerTool } from '../lib/webmcp.js';
import { apiUrl } from '../config/api.js';

const MAX_RESULTS = 20;
const SCHEMA = Object.freeze({
  type: 'object',
  properties: { player: { type: 'string', description: 'Player name, e.g. "Himass" or "TanVuu"' } },
});

// Reads from data sources (not React state) → no stale closure, deps can stay []
async function queryClips(player) {
  const needle = String(player ?? '').trim().toLowerCase().slice(0, 40);
  const [evidence, reels] = await Promise.all([
    fetch(`${import.meta.env.BASE_URL}data/evidence.json`).then((r) => r.json()),
    fetch(apiUrl('/api/v2/reels')).then((r) => (r.ok ? r.json() : [])).catch(() => []),
  ]);
  const match = (p) => !needle || String(p).toLowerCase().includes(needle);
  return {
    player: needle || 'all',
    evidence: evidence.filter((e) => match(e.player)).slice(0, MAX_RESULTS)
      .map(({ _id, title, tag, recordedAt, durationSec }) => ({ _id, title, tag, recordedAt, durationSec })),
    reels: reels.filter((r) => match(r.player)).slice(0, MAX_RESULTS)
      .map(({ _id, title, endorsements, telemetry }) => ({ _id, title, endorsements, telemetry })),
  };
}

export function useEvidenceMcp() {
  useEffect(
    () =>
      registerTool({
        name: 'searchEvidenceClips',
        description: 'Query FPS telemetry and handcam clips by player (read-only).',
        inputSchema: SCHEMA,
        parameters: SCHEMA, // slide naming; same schema
        readOnlyHint: true,
        annotations: { readOnlyHint: true },
        execute: async ({ player } = {}) => queryClips(player),
      }),
    [], // returned function = unregisterTool on unmount
  );
}