import { describe, it, expect } from 'vitest';
import {
  buildForecastSummaries,
  calculateEnvironmentalLoad,
  computeTrainingZones,
  findBestForecastHour,
  generateActions,
  getELSCategory,
  getRecommendation,
  getRecommendationDetail,
  parseLocalHourFromIso
} from '../src/engine.js';
import {
  formatTemperatureDual,
  formatTemperatureSingle,
  formatWindSpeed,
  getDewPointLabel
} from '../src/format.js';
import {
  applyQueryToState,
  createInitialState,
  createScenarioSnapshot,
  encodeStateToQuery,
  loadStateFromStorage,
  RECENT_CITIES_KEY,
  SCENARIOS_KEY,
  STORAGE_KEY
} from '../src/state.js';
import { parseWeatherPayload } from '../src/weather.js';

describe('v3 Engine: ELS categories, nighttime solar, and rh guard', () => {
  it('maps every ELS band to the right category and color', () => {
    expect(getELSCategory(0)).toEqual({ category: 'Ideal', color: 'emerald' });
    expect(getELSCategory(25)).toEqual({ category: 'Warm', color: 'cyan' });
    expect(getELSCategory(50)).toEqual({ category: 'Demanding', color: 'amber' });
    expect(getELSCategory(70)).toEqual({ category: 'High Stress', color: 'orange' });
    expect(getELSCategory(95)).toEqual({ category: 'Extreme', color: 'rose' });
  });

  it('sets solar load to 0 at night even with 0% cloud cover', () => {
    const day = calculateEnvironmentalLoad(28, 60, 0, 0, true);
    const night = calculateEnvironmentalLoad(28, 60, 0, 0, false);
    expect(day.solar).toBe(10);
    expect(night.solar).toBe(0);
    expect(night.els).toBe(day.els - 10);
  });

  it('does not produce NaN dew point when rh is 0', () => {
    const res = calculateEnvironmentalLoad(20, 0, 0, 50);
    expect(Number.isFinite(res.t_dp)).toBe(true);
    expect(Number.isFinite(res.els)).toBe(true);
  });
});

describe('v3 Engine: AQI overrides and Repetition (R) Pace', () => {
  it('overrides thermal recommendation to avoid when AQI > 200', () => {
    const detail = getRecommendationDetail(10, 'easy', 'medium', 225);
    expect(detail.level).toBe('avoid');
    expect(detail.aqiOverride).toBe(true);
  });

  it('caps recommendation at modify when AQI is 151-200', () => {
    expect(getRecommendation(10, 'easy', 'medium', 175)).toBe('modify');
  });

  it('caps high-intensity workouts at acceptable when AQI is 101-150', () => {
    expect(getRecommendation(5, 'intervals', 'medium', 120)).toBe('acceptable');
    expect(getRecommendation(5, 'easy', 'medium', 120)).toBe('recommended');
  });

  it('adds an AQI action item when AQI > 150', () => {
    const actions = generateActions(15, 1.0, 'Easy Run', 'modify', 300, 'metric', 180);
    expect(actions.some(a => a.type === 'aqi')).toBe(true);
  });

  it('computes all 5 training zones including Repetition (R) Pace in ascending speed order', () => {
    const zones = computeTrainingZones(50, 1.05);
    expect(zones).toHaveLength(5);
    expect(zones[4].def.id).toBe('r');
    expect(zones[4].def.shortName).toBe('R-Pace');
    for (let i = 1; i < zones.length; i++) {
      expect(zones[i].baseAvg).toBeLessThan(zones[i - 1].baseAvg);
    }
  });
});

describe('v3 Forecast & Weather Parsing', () => {
  it('parses local hour directly from Open-Meteo ISO strings without browser timezone skew', () => {
    expect(parseLocalHourFromIso('2026-08-06T06:00')).toBe(6);
    expect(parseLocalHourFromIso('2026-08-06T23:00')).toBe(23);
  });

  it('prefers runnable waking hours (05:00-21:00) for best window to run', () => {
    const hourly = {
      time: [
        '2026-08-06T03:00',
        '2026-08-06T06:00',
        '2026-08-06T14:00'
      ],
      temperature_2m: [14, 18, 35],
      relative_humidity_2m: [40, 50, 80],
      wind_speed_10m: [5, 5, 0],
      cloud_cover: [0, 20, 0],
      is_day: [0, 1, 1]
    };
    const summaries = buildForecastSummaries(hourly, 2);
    expect(summaries[0].elsResult.solar).toBe(0); // 03:00 night
    const best = findBestForecastHour(summaries, 5, 21);
    expect(best?.hour).toBe(6); // picks 06:00 runnable hour over 03:00 AM
  });

  it('clamps extreme Open-Meteo values and merges hourly AQI', () => {
    const parsed = parseWeatherPayload(
      {
        current: {
          time: '2026-08-06T15:00',
          temperature_2m: 58,
          relative_humidity_2m: 4,
          wind_speed_10m: 90,
          cloud_cover: 10,
          is_day: 0
        },
        hourly: {
          time: ['2026-08-06T15:00'],
          temperature_2m: [30],
          relative_humidity_2m: [60],
          wind_speed_10m: [10],
          cloud_cover: [20],
          is_day: [1]
        }
      },
      {
        current: { us_aqi: 82.6 },
        hourly: { us_aqi: [83] }
      }
    );
    expect(parsed.temperatureC).toBe(50);
    expect(parsed.relativeHumidity).toBe(10);
    expect(parsed.windSpeedKmh).toBe(60);
    expect(parsed.isDay).toBe(false);
    expect(parsed.airQualityIndex).toBe(83);
    expect(parsed.currentHour).toBe(15);
    expect(parsed.forecast?.us_aqi?.[0]).toBe(83);
  });
});

describe('v3 Formatters, URL State & Scenario Snapshots', () => {
  it('formats wind speed and dual temperatures according to unit system', () => {
    expect(formatWindSpeed(20, 'metric')).toBe('20 km/h');
    expect(formatWindSpeed(20, 'imperial')).toBe('12 mph');
    expect(formatTemperatureDual(20, 'metric', 0)).toBe('20°C / 68°F');
    expect(formatTemperatureDual(20, 'imperial', 0)).toBe('68°F / 20°C');
    expect(formatTemperatureSingle(20, 'imperial', 0)).toBe('68°F');
    expect(getDewPointLabel(22).label).toContain('Extreme');
  });

  it('round-trips state cleanly through URL query parameters', () => {
    const src = createInitialState();
    src.distanceMeters = 10000;
    src.minutes = 42;
    src.seconds = 30;
    src.temperatureC = 29;
    src.relativeHumidity = 75;
    src.windSpeedKmh = 12;
    src.cloudCover = 20;
    src.unit = 'imperial';
    src.heatTolerance = 'high';
    src.airQualityIndex = 95;

    const query = encodeStateToQuery(src);
    const dst = createInitialState();
    expect(applyQueryToState(query, dst)).toBe(true);
    expect(dst.distanceMeters).toBe(10000);
    expect(dst.minutes).toBe(42);
    expect(dst.seconds).toBe(30);
    expect(dst.temperatureC).toBe(29);
    expect(dst.relativeHumidity).toBe(75);
    expect(dst.windSpeedKmh).toBe(12);
    expect(dst.cloudCover).toBe(20);
    expect(dst.unit).toBe('imperial');
    expect(dst.heatTolerance).toBe('high');
    expect(dst.airQualityIndex).toBe(95);
  });

  it('builds a scenario snapshot with adjusted race times and paces', () => {
    const st = createInitialState();
    st.distanceMeters = 5000;
    st.minutes = 20;
    st.temperatureC = 32;
    st.relativeHumidity = 80;
    const snap = createScenarioSnapshot(st, 'Summer Tempo');
    expect(snap.label).toBe('Summer Tempo');
    expect(snap.vdot).toBeGreaterThan(48);
    expect(snap.equiv5kSec).toBeGreaterThan(1200);
    expect(snap.easyPaceSecKm).toBeGreaterThan(250);
  });

  it('rejects non-finite required weather fields instead of producing NaN', () => {
    expect(() =>
      parseWeatherPayload({ current: { temperature_2m: undefined, relative_humidity_2m: 50 } }, null)
    ).toThrow('Weather data incomplete');
    expect(() =>
      parseWeatherPayload({ current: { temperature_2m: 20, relative_humidity_2m: null } }, null)
    ).toThrow();
  });

  it('clamps out-of-range numbers and filters malformed items when loading localStorage', () => {
    const mem = new Map<string, string>();
    const prev = (globalThis as any).localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: {
        getItem: (k: string) => mem.get(k) ?? null,
        setItem: (k: string, v: string) => { mem.set(k, v); },
        removeItem: (k: string) => { mem.delete(k); }
      }
    });
    try {
      mem.set(STORAGE_KEY, JSON.stringify({ temperatureC: 999, relativeHumidity: -5, distanceMeters: 5000 }));
      mem.set(RECENT_CITIES_KEY, JSON.stringify([{ name: 'Paris [FR]', lat: 48.8, lon: 2.3 }, { bad: true }]));
      mem.set(SCENARIOS_KEY, JSON.stringify([{ id: 'bad' }]));

      const st = createInitialState();
      loadStateFromStorage(st);
      expect(st.temperatureC).toBe(50);
      expect(st.relativeHumidity).toBe(10);
      expect(st.recentCities).toHaveLength(1);
      expect(st.scenarios).toHaveLength(0);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: prev });
    }
  });
});
