import { memo, useMemo } from 'react';
import { badgeFor, calcZoneDelta } from '../utils/telemetry.js';

function RecoilTelemetryHud({ telemetry, zone }) {
  const { fps, verticalRecoilDeg, syncOffsetMs } = telemetry;

  // Derived during render (Slide 30) — recomputed only when recoil or zone changes
  const regionalVariance = useMemo(() => calcZoneDelta(verticalRecoilDeg, zone), [verticalRecoilDeg, zone]);
  const badgeState = badgeFor(fps);
  const sign = regionalVariance > 0 ? '+' : '';

  return (
    <div
      className={`hud-overlay-canvas hud--${badgeState.toLowerCase()}`}
      role="group"
      aria-label="Recoil telemetry (synthetic demo data)"
    >
      <span className="hud__badge">{badgeState}</span>
      <dl className="hud__metrics">
        <div><dt>fps</dt><dd>{fps.toFixed(1)}</dd></div>
        <div><dt>recoil</dt><dd>{verticalRecoilDeg.toFixed(1)}°</dd></div>
        <div><dt>Δ{zone}</dt><dd>{sign}{regionalVariance.toFixed(1)}°</dd></div>
        <div><dt>sync</dt><dd>{syncOffsetMs}ms</dd></div>
      </dl>
      <span className="hud__note">synthetic demo data</span>
    </div>
  );
}

export default memo(RecoilTelemetryHud);