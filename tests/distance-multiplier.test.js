import { describe, it, expect } from 'vitest';
import { getDistancePaceMultiplier } from '../src/engine.js';

describe('getDistancePaceMultiplier', () => {
  const m = 1.2;

  it('applies the smallest penalty to a 5K', () => {
    expect(getDistancePaceMultiplier(m, 5000)).toBe(1.10);
  });

  it('applies an intermediate penalty to a 10K', () => {
    expect(getDistancePaceMultiplier(m, 10000)).toBe(1.14);
  });

  it('applies a larger penalty to a half marathon', () => {
    expect(getDistancePaceMultiplier(m, 21097.5)).toBe(1.18);
  });

  it('applies the largest penalty to a full marathon', () => {
    expect(getDistancePaceMultiplier(m, 42195)).toBe(1.23);
  });

  it('penalty increases monotonically with distance', () => {
    const penalties = [5000, 10000, 21097.5, 42195].map(d => getDistancePaceMultiplier(m, d) - 1);
    for (let i = 1; i < penalties.length; i++) {
      expect(penalties[i]).toBeGreaterThan(penalties[i - 1]);
    }
  });

  it('5K penalty is roughly half the full marathon penalty', () => {
    const p5k = getDistancePaceMultiplier(m, 5000) - 1;
    const pFull = getDistancePaceMultiplier(m, 42195) - 1;
    expect(p5k).toBeGreaterThan(pFull * 0.4);
    expect(p5k).toBeLessThan(pFull * 0.6);
  });

  it('interpolates linearly between anchors', () => {
    expect(getDistancePaceMultiplier(m, 15000)).toBe(1.158);
  });

  it('clamps below 5K to the 5K weight', () => {
    expect(getDistancePaceMultiplier(m, 3000)).toBe(1.10);
  });

  it('clamps above the marathon to the marathon weight', () => {
    expect(getDistancePaceMultiplier(m, 50000)).toBe(1.23);
  });

  it('returns 1.0 for every distance when m_pace is 1.0', () => {
    expect(getDistancePaceMultiplier(1.0, 5000)).toBe(1.0);
    expect(getDistancePaceMultiplier(1.0, 42195)).toBe(1.0);
  });
});
