import { describe, it, expect } from 'vitest';

// VDOT helper functions extracted from index.html for unit testing
// These implement Jack Daniels' VDOT physiology model

function getVO2Cost(v) {
  return -4.60 + 0.182258 * v + 0.000104 * v * v;
}

function getDropFactor(t) {
  return 0.2989558 * Math.exp(-0.1932605 * t) + 0.1894393 * Math.exp(-0.012778 * t) + 0.8;
}

function getVelocityFromVO2(vo2) {
  const a = 0.000104;
  const b = 0.182258;
  const c = -(4.60 + vo2);
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return 0;
  return (-b + Math.sqrt(discriminant)) / (2 * a);
}

function getEquivTimeForVDOT(vdot, distanceMeters) {
  let tMin = 0.5;
  let tMax = 600.0;

  for (let i = 0; i < 25; i++) {
    const t = (tMin + tMax) / 2;
    const v = distanceMeters / t;
    const vo2 = getVO2Cost(v);
    const g = getDropFactor(t);
    const computedVDOT = vo2 / g;

    if (computedVDOT > vdot) {
      tMin = t;
    } else {
      tMax = t;
    }
  }
  return (tMin + tMax) / 2;
}

describe('getVO2Cost', () => {
  it('returns negative VO2 for zero velocity', () => {
    expect(getVO2Cost(0)).toBe(-4.60);
  });

  it('returns positive VO2 for typical running speeds', () => {
    // 200 m/min ≈ 12 km/h ≈ easy pace
    const vo2 = getVO2Cost(200);
    expect(vo2).toBeGreaterThan(30);
    expect(vo2).toBeLessThan(50);
  });

  it('increases with velocity', () => {
    const slow = getVO2Cost(150);
    const fast = getVO2Cost(300);
    expect(fast).toBeGreaterThan(slow);
  });

  it('is approximately quadratic', () => {
    // At moderate speeds the quadratic term is small
    const v1 = 200;
    const v2 = 250;
    const linear = -4.60 + 0.182258 * v2;
    const full = getVO2Cost(v2);
    // Quadratic term adds a small positive contribution
    expect(full).toBeGreaterThan(linear);
  });
});

describe('getDropFactor', () => {
  it('returns value > 1.0 for very short durations', () => {
    // At 1 minute, drop factor exceeds 1.0 (exponential overshoot)
    const g = getDropFactor(1);
    expect(g).toBeGreaterThan(1.0);
  });

  it('decreases with longer durations', () => {
    const g1 = getDropFactor(1);
    const g10 = getDropFactor(10);
    const g60 = getDropFactor(60);
    expect(g10).toBeLessThan(g1);
    expect(g60).toBeLessThan(g10);
  });

  it('approaches 0.8 for very long durations', () => {
    // As t → ∞, both exponentials → 0, so g → 0.8
    const g = getDropFactor(600);
    expect(g).toBeCloseTo(0.8, 2);
  });

  it('returns a finite value for t=0', () => {
    const g = getDropFactor(0);
    expect(isFinite(g)).toBe(true);
    // At t=0: 0.2989558 * 1 + 0.1894393 * 1 + 0.8 = 1.288...
    expect(g).toBeCloseTo(1.288, 2);
  });
});

describe('getVelocityFromVO2', () => {
  it('returns a non-negative velocity for valid VO2 inputs', () => {
    // Typical VO2 values should always produce positive velocity
    const v = getVelocityFromVO2(30);
    expect(v).toBeGreaterThan(0);
  });

  it('returns 0 for extreme negative VO2 that yields negative velocity', () => {
    // Very negative VO2 can produce negative velocity from quadratic formula
    const v = getVelocityFromVO2(-100);
    expect(v).toBeLessThanOrEqual(0);
  });

  it('returns positive velocity for typical VO2 values', () => {
    // VO2max ≈ 60 for a good runner
    const v = getVelocityFromVO2(60);
    expect(v).toBeGreaterThan(0);
    expect(isFinite(v)).toBe(true);
  });

  it('increases with higher VO2', () => {
    const v40 = getVelocityFromVO2(40);
    const v60 = getVelocityFromVO2(60);
    expect(v60).toBeGreaterThan(v40);
  });

  it('round-trips with getVO2Cost', () => {
    // If we compute VO2 from velocity, then reverse it, we should get the same velocity
    const originalV = 250;
    const vo2 = getVO2Cost(originalV);
    const recoveredV = getVelocityFromVO2(vo2);
    expect(recoveredV).toBeCloseTo(originalV, 0);
  });
});

describe('getEquivTimeForVDOT', () => {
  it('returns time in minutes (not seconds)', () => {
    // VDOT 50, 5K: should be around 20-25 minutes
    const t = getEquivTimeForVDOT(50, 5000);
    expect(t).toBeGreaterThan(15);
    expect(t).toBeLessThan(35);
  });

  it('longer distances take more time', () => {
    const t5k = getEquivTimeForVDOT(50, 5000);
    const t10k = getEquivTimeForVDOT(50, 10000);
    const half = getEquivTimeForVDOT(50, 21097.5);
    const full = getEquivTimeForVDOT(50, 42195);
    expect(t10k).toBeGreaterThan(t5k);
    expect(half).toBeGreaterThan(t10k);
    expect(full).toBeGreaterThan(half);
  });

  it('higher VDOT means faster times', () => {
    const t40 = getEquivTimeForVDOT(40, 5000);
    const t60 = getEquivTimeForVDOT(60, 5000);
    expect(t60).toBeLessThan(t40);
  });

  it('VDOT 50 5K is approximately 19-21 minutes', () => {
    const t = getEquivTimeForVDOT(50, 5000);
    const min = Math.floor(t);
    // Should be around 19-21 minutes
    expect(min).toBeGreaterThanOrEqual(19);
    expect(min).toBeLessThanOrEqual(21);
  });

  it('handles very low VDOT values', () => {
    const t = getEquivTimeForVDOT(20, 5000);
    expect(t).toBeGreaterThan(0);
    expect(isFinite(t)).toBe(true);
  });

  it('handles very high VDOT values', () => {
    const t = getEquivTimeForVDOT(85, 5000);
    expect(t).toBeGreaterThan(0);
    expect(t).toBeLessThan(20); // sub-20 5K
  });
});
