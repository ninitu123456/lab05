// Synthetic per-region recoil baselines (demo values, not official data)
export const ZONE_BASELINE_DEG = Object.freeze({ SEA: 14.0, KR: 14.5, CN: 14.8, EU: 13.9, NA: 14.1 });

/** Regional variance of vertical recoil vs the zone baseline, 1 decimal */
export function calcZoneDelta(verticalRecoilDeg, zone) {
  const base = ZONE_BASELINE_DEG[zone] ?? ZONE_BASELINE_DEG.SEA;
  return Math.round((verticalRecoilDeg - base) * 10) / 10;
}

/** Slide 30: NOMINAL ≥ 59.4 fps, MARGINAL ≥ 55, DESYNC < 55 */
export function badgeFor(fps) {
  if (fps >= 59.4) return 'NOMINAL';
  if (fps >= 55) return 'MARGINAL';
  return 'DESYNC';
}