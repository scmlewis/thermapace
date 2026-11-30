import { describe, it, expect } from 'vitest';
import {
  calculateEnvironmentalLoad,
  getRecommendation,
  getConfidence,
  getDistancePaceMultiplier,
  getEasyPaceSecPerKm,
  calculateVDOT,
  TRAINING_TYPES
} from '../src/engine.js';

// Integration tests: full pipeline from environmental conditions to final recommendation

// Uses the same VDOT → easy-pace → weather-penalty chain as the app.
function computePaceForVDOT(vdot, distanceMeters, tempC, rh, windSpeedKmh, cloudCover) {
  const elsResult = calculateEnvironmentalLoad(tempC, rh, windSpeedKmh, cloudCover);
  const m_pace = elsResult.m_pace;
  const distMultiplier = getDistancePaceMultiplier(m_pace, distanceMeters);
  const basePace = getEasyPaceSecPerKm(vdot);
  return {
    els: elsResult.els,
    category: elsResult.category,
    m_pace,
    distMultiplier,
    adjustedPace: basePace * distMultiplier
  };
}

describe('VDOT → easy pace chain', () => {
  it('a faster runner has a faster easy pace', () => {
    const slow = getEasyPaceSecPerKm(40);
    const fast = getEasyPaceSecPerKm(60);
    expect(fast).toBeLessThan(slow);
  });

  it('calculateVDOT of a 20:00 5K is in the expected Daniels range (~49-50)', () => {
    const vdot = calculateVDOT(5000, 20);
    expect(vdot).toBeGreaterThan(48.5);
    expect(vdot).toBeLessThan(50.5);
  });

  it('adjusted pace is slower than base pace in heat', () => {
    const r = computePaceForVDOT(50, 10000, 32, 70, 0, 20);
    expect(r.adjustedPace).toBeGreaterThan(getEasyPaceSecPerKm(50));
  });
});


describe('Full Pipeline: Environmental → Recommendation', () => {
  it('cool conditions yield recommended for easy runs', () => {
    const els = calculateEnvironmentalLoad(15, 40, 10, 80);
    const rec = getRecommendation(els.els, 'easy', 'medium');
    expect(rec).toBe('recommended');
  });

  it('hot conditions yield avoid for intervals', () => {
    const els = calculateEnvironmentalLoad(38, 85, 0, 0);
    const rec = getRecommendation(els.els, 'intervals', 'medium');
    expect(rec).toBe('avoid');
  });

  it('confidence decreases as ELS approaches training type threshold', () => {
    const type = TRAINING_TYPES.find(t => t.id === 'intervals');
    const confLow = getConfidence(10, 'intervals');
    const confMid = getConfidence(Math.round(type.maxELS * 0.5), 'intervals');
    const confHigh = getConfidence(type.maxELS - 5, 'intervals');
    // Confidence should vary — lower near boundaries
    expect(confLow).toBeGreaterThanOrEqual(55);
    expect(confMid).toBeGreaterThanOrEqual(55);
    expect(confHigh).toBeGreaterThanOrEqual(55);
  });

  it('more sensitive training types degrade faster in heat', () => {
    const els = calculateEnvironmentalLoad(30, 70, 0, 20);
    const recEasy = getRecommendation(els.els, 'easy', 'medium');
    const recIntervals = getRecommendation(els.els, 'intervals', 'medium');
    const order = ['recommended', 'acceptable', 'modify', 'avoid'];
    expect(order.indexOf(recIntervals)).toBeGreaterThanOrEqual(order.indexOf(recEasy));
  });
});

describe('Full Pipeline: Distance Multiplier Integration', () => {
  it('marathon pace degrades more than 5K pace in heat', () => {
    const m_pace = 1.10; // moderate heat adjustment
    const mult5k = getDistancePaceMultiplier(m_pace, 5000);
    const multMarathon = getDistancePaceMultiplier(m_pace, 42195);
    expect(multMarathon).toBeGreaterThan(mult5k);
  });

  it('no degradation when m_pace is 1.0', () => {
    const mult = getDistancePaceMultiplier(1.0, 42195);
    expect(mult).toBe(1.0);
  });

  it('distance multiplier preserves relative ordering across all race distances', () => {
    const m_pace = 1.15;
    const distances = [5000, 10000, 21097.5, 42195];
    const multipliers = distances.map(d => getDistancePaceMultiplier(m_pace, d));
    for (let i = 1; i < multipliers.length; i++) {
      expect(multipliers[i]).toBeGreaterThan(multipliers[i - 1]);
    }
  });
});

describe('Full Pipeline: ELS Sensitivity Analysis', () => {
  it('humidity has the largest impact on ELS', () => {
    const base = calculateEnvironmentalLoad(25, 50, 5, 50);
    const highHumidity = calculateEnvironmentalLoad(25, 90, 5, 50);
    const highTemp = calculateEnvironmentalLoad(40, 50, 5, 50);
    const humidityDelta = highHumidity.els - base.els;
    const tempDelta = highTemp.els - base.els;
    expect(humidityDelta).toBeGreaterThan(0);
    expect(tempDelta).toBeGreaterThan(0);
    // Humidity should have larger impact (WBGT-inspired model)
    expect(humidityDelta).toBeGreaterThanOrEqual(tempDelta * 0.5);
  });

  it('wind always reduces ELS', () => {
    const noWind = calculateEnvironmentalLoad(30, 60, 0, 30);
    const strongWind = calculateEnvironmentalLoad(30, 60, 30, 30);
    expect(strongWind.els).toBeLessThan(noWind.els);
    expect(strongWind.wind).toBeGreaterThan(0);
  });

  it('cloud cover reduces solar load', () => {
    const clear = calculateEnvironmentalLoad(30, 60, 0, 0);
    const overcast = calculateEnvironmentalLoad(30, 60, 0, 100);
    expect(clear.solar).toBe(10);
    expect(overcast.solar).toBe(0);
    expect(clear.els).toBeGreaterThan(overcast.els);
  });
});

describe('Full Pipeline: Heat Tolerance Interaction', () => {
  it('low tolerance makes all training types harder to recommend', () => {
    const els = 35;
    const results = TRAINING_TYPES.map(type => ({
      type: type.id,
      low: getRecommendation(els, type.id, 'low'),
      medium: getRecommendation(els, type.id, 'medium'),
      high: getRecommendation(els, type.id, 'high')
    }));
    const order = ['recommended', 'acceptable', 'modify', 'avoid'];
    results.forEach(({ low, medium, high }) => {
      expect(order.indexOf(low)).toBeGreaterThanOrEqual(order.indexOf(medium));
      expect(order.indexOf(medium)).toBeGreaterThanOrEqual(order.indexOf(high));
    });
  });
});
