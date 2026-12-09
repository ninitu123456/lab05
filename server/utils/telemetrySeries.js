// Deterministic SYNTHETIC sub-second series derived from a reel's HUD summary (demo data, not real telemetry)
const SAMPLES = 20;
const STEP_MS = 100;

const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

export function buildTelemetrySeries(hud) {
  const { fps = 60, verticalRecoilDeg = 0, syncOffsetMs = 0 } = hud ?? {};
  const frameDeltaMs = round(1000 / Math.max(fps, 1));
  const samples = Array.from({ length: SAMPLES }, (_, i) => ({
    tMs: i * STEP_MS,
    recoilDeg: round(verticalRecoilDeg + 0.6 * Math.sin(i * 0.9)),
    desyncMs: round(syncOffsetMs + 1.5 * Math.cos(i * 0.7), 1),
    frameDeltaMs: round(frameDeltaMs + 0.4 * Math.sin(i * 1.3)),
  }));
  const peakRecoilDeg = samples.reduce((m, s) => Math.max(m, s.recoilDeg), 0);
  return {
    synthetic: true,
    stepMs: STEP_MS,
    summary: { fps, verticalRecoilDeg, syncOffsetMs, frameDeltaMs, peakRecoilDeg },
    samples,
  };
}