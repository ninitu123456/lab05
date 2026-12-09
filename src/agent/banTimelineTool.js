import { apiUrl } from '../config/api.js';
import { CASE_TIMELINE } from '../constants/caseTimeline.js';

const DAY_MS = 86_400_000;

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `HTTP ${res.status}`);
  return body;
}

/**
 * Compares the SOURCED official timeline (constants/caseTimeline.js) with the handcam clip
 * timestamps of the reel's player. Read-only. Always returns caveats so an agent cannot
 * present synthetic demo records as proof about real people.
 */
export async function queryBanLog(reelId) {
  const reel = await getJson(apiUrl(`/api/v2/reels/${reelId}`));
  const evidence = await getJson(`${import.meta.env.BASE_URL}data/evidence.json`);

  const banEvent = CASE_TIMELINE.find((e) => e.id === 'permanent-ban');
  const banAt = new Date(banEvent.date);

  const handcam = evidence
    .filter((e) => e.player === reel.player && e.tag === 'handcam')
    .map((e) => ({
      _id: e._id,
      title: e.title,
      stage: e.stage,
      recordedAt: e.recordedAt,
      daysBeforeBan: Math.round((banAt - new Date(e.recordedAt)) / DAY_MS),
    }))
    .sort((a, b) => new Date(a.recordedAt) - new Date(b.recordedAt));

  return {
    player: reel.player,
    reelId: reel._id,
    officialTimeline: CASE_TIMELINE.map(({ date, dateLabel, title, sources }) => ({
      date: date ?? dateLabel,
      title,
      sources: sources.map((s) => s.url),
    })),
    handcamClips: handcam,
    summary: {
      handcamClipCount: handcam.length,
      allClipsBeforeBan: handcam.every((c) => c.daysBeforeBan >= 0),
      lastClipDaysBeforeBan: handcam.length ? handcam.at(-1).daysBeforeBan : null,
    },
    caveats: [
      'Handcam clips in this dashboard are synthetic demo records, not real footage.',
      'Reported reason for the ban is use of external information / other players’ broadcasts; handcam or recoil data cannot confirm or refute that by itself.',
    ],
  };
}