// Dynamic athletic SVG graphics: 180-degree ELS radial chronograph gauge & 400m stadium track visualizer.
import type { ELSColor } from '../engine.js';

const COLOR_HEX: Record<ELSColor, string> = {
  emerald: '#10B981',
  cyan: '#38BDF8',
  amber: '#F59E0B',
  orange: '#FF6B2C',
  rose: '#F43F5E'
};

// Update the 180-degree Garmin/COROS-style radial ELS chronograph gauge
export function updateRadialElsGauge(els: number, color: ELSColor): void {
  const needle = document.getElementById('els-gauge-needle');
  const dot = document.getElementById('els-gauge-dot');
  const clamped = Math.max(0, Math.min(100, els));
  // 0 ELS -> -90 deg (left), 50 ELS -> 0 deg (top), 100 ELS -> +90 deg (right)
  const angleDeg = -90 + (clamped / 100) * 180;

  if (needle) {
    needle.setAttribute('transform', `rotate(${angleDeg.toFixed(1)} 110 105)`);
  }
  if (dot) {
    dot.setAttribute('fill', COLOR_HEX[color] || '#10B981');
  }
}

// Update the 400m stadium track oval visualizer for the selected split distance
export function updateTrackLapGraphic(splitMeters: number): void {
  const lapLabel = document.getElementById('track-laps-label');
  const arcHighlight = document.getElementById('track-lap-arc');
  if (!lapLabel) return;

  const laps = splitMeters / 400;
  const formattedLaps =
    Math.abs(laps - Math.round(laps)) < 0.05
      ? `${Math.round(laps)} ${Math.round(laps) === 1 ? 'lap' : 'laps'}`
      : `${laps.toFixed(2)} laps`;

  lapLabel.textContent = `${formattedLaps} on 400m track`;

  if (arcHighlight) {
    // Perimeter of the middle track oval rect (width 156, height 56, rx 28):
    // 2 straightaways of (156 - 56) = 200 + circle circumference (pi * 56 ≈ 175.9) ≈ 376
    const totalLen = 376;
    const fraction = laps >= 1 ? 1 : Math.max(0.25, laps);
    const dash = Math.round(totalLen * fraction);
    arcHighlight.setAttribute('stroke-dasharray', `${dash} ${totalLen}`);
  }
}
