// Typed state store, localStorage persistence, URL share serialization, and scenario comparison.
import {
  calculateEnvironmentalLoad,
  calculateVDOT,
  computeTrainingZones,
  getDistancePaceMultiplier,
  getEquivTimeForVDOT,
  type ForecastHourly,
  type HeatTolerance,
  type TrainingTypeId,
  type UnitSystem,
  type ViewMode
} from './engine.js';

export type TabId = 'config' | 'paces' | 'insights';

export interface LiveWeatherSnapshot {
  temperatureC: number;
  relativeHumidity: number;
  windSpeedKmh: number;
  cloudCover: number;
  isDay: boolean;
  airQualityIndex: number | null;
}

export interface SavedCity {
  name: string;
  lat: number;
  lon: number;
}

export interface SavedScenario {
  id: string;
  label: string;
  createdAt: number;
  temperatureC: number;
  relativeHumidity: number;
  windSpeedKmh: number;
  cloudCover: number;
  isDay: boolean;
  airQualityIndex: number | null;
  els: number;
  category: string;
  color: string;
  m_pace: number;
  vdot: number | null;
  equiv5kSec: number | null;
  equiv10kSec: number | null;
  equivHalfSec: number | null;
  equivFullSec: number | null;
  easyPaceSecKm: number | null;
  thresholdPaceSecKm: number | null;
}

export interface AppState {
  distanceMeters: number;
  hours: number;
  minutes: number;
  seconds: number;
  temperatureC: number;
  relativeHumidity: number;
  windSpeedKmh: number;
  cloudCover: number;
  isDay: boolean;
  splitDistance: number;
  viewMode: ViewMode;
  activeTab: TabId;
  unit: UnitSystem;
  heatTolerance: HeatTolerance;
  selectedWorkout: TrainingTypeId;
  locationName: string | null;
  forecast: ForecastHourly | null;
  forecastCurrentHour: number | null;
  previewHourIndex: number | null;
  liveSnapshot: LiveWeatherSnapshot | null;
  airQualityIndex: number | null;
  lastSyncedAt: number | null;
  scenarios: SavedScenario[];
  recentCities: SavedCity[];
}

export const STORAGE_KEY = 'vdot_pace_state';
export const SCENARIOS_KEY = 'thermapace_scenarios';
export const RECENT_CITIES_KEY = 'thermapace_recent_cities';
export const MAX_SCENARIOS = 3;
export const MAX_RECENT_CITIES = 5;

export const DEFAULTS: Pick<
  AppState,
  | 'distanceMeters'
  | 'hours'
  | 'minutes'
  | 'seconds'
  | 'temperatureC'
  | 'relativeHumidity'
  | 'windSpeedKmh'
  | 'cloudCover'
  | 'isDay'
  | 'splitDistance'
  | 'viewMode'
  | 'unit'
  | 'heatTolerance'
  | 'selectedWorkout'
> = {
  distanceMeters: 5000,
  hours: 0,
  minutes: 0,
  seconds: 0,
  temperatureC: 15,
  relativeHumidity: 50,
  windSpeedKmh: 0,
  cloudCover: 50,
  isDay: true,
  splitDistance: 1000,
  viewMode: 'pace',
  unit: 'metric',
  heatTolerance: 'medium',
  selectedWorkout: 'easy'
};

export function createInitialState(): AppState {
  return {
    ...DEFAULTS,
    activeTab: 'config',
    locationName: null,
    forecast: null,
    forecastCurrentHour: null,
    previewHourIndex: null,
    liveSnapshot: null,
    airQualityIndex: null,
    lastSyncedAt: null,
    scenarios: [],
    recentCities: []
  };
}

export function saveStateToStorage(state: AppState): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        distanceMeters: state.distanceMeters,
        hours: state.hours,
        minutes: state.minutes,
        seconds: state.seconds,
        temperatureC: state.temperatureC,
        relativeHumidity: state.relativeHumidity,
        windSpeedKmh: state.windSpeedKmh,
        cloudCover: state.cloudCover,
        isDay: state.isDay,
        viewMode: state.viewMode,
        splitDistance: state.splitDistance,
        activeTab: state.activeTab,
        unit: state.unit,
        heatTolerance: state.heatTolerance,
        selectedWorkout: state.selectedWorkout,
        airQualityIndex: state.airQualityIndex,
        locationName: state.locationName
      })
    );
    localStorage.setItem(SCENARIOS_KEY, JSON.stringify(state.scenarios));
    localStorage.setItem(RECENT_CITIES_KEY, JSON.stringify(state.recentCities));
  } catch (e) {
    console.error('Error saving state', e);
  }
}

function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function clampFinite(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function isValidSavedCity(item: unknown): item is SavedCity {
  if (!item || typeof item !== 'object') return false;
  const c = item as Record<string, unknown>;
  return typeof c.name === 'string' && c.name.trim().length > 0 && isFiniteNumber(c.lat) && isFiniteNumber(c.lon);
}

function isValidSavedScenario(item: unknown): item is SavedScenario {
  if (!item || typeof item !== 'object') return false;
  const s = item as Record<string, unknown>;
  return (
    typeof s.id === 'string' &&
    typeof s.label === 'string' &&
    isFiniteNumber(s.temperatureC) &&
    isFiniteNumber(s.relativeHumidity) &&
    isFiniteNumber(s.windSpeedKmh) &&
    isFiniteNumber(s.els) &&
    typeof s.category === 'string' &&
    typeof s.color === 'string' &&
    isFiniteNumber(s.m_pace)
  );
}

export function loadStateFromStorage(state: AppState): boolean {
  let loaded = false;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const data = JSON.parse(saved);
      if (data && typeof data === 'object') {
        if (isFiniteNumber(data.distanceMeters) && data.distanceMeters >= 0 && data.distanceMeters <= 500000) {
          state.distanceMeters = data.distanceMeters;
        }
        if (isFiniteNumber(data.hours)) state.hours = clampFinite(Math.floor(data.hours), 0, 99);
        if (isFiniteNumber(data.minutes)) state.minutes = clampFinite(Math.floor(data.minutes), 0, 59);
        if (isFiniteNumber(data.seconds)) state.seconds = clampFinite(Math.floor(data.seconds), 0, 59);
        if (isFiniteNumber(data.temperatureC)) state.temperatureC = clampFinite(Math.round(data.temperatureC), 0, 50);
        if (isFiniteNumber(data.relativeHumidity)) state.relativeHumidity = clampFinite(Math.round(data.relativeHumidity), 10, 100);
        if (isFiniteNumber(data.windSpeedKmh)) state.windSpeedKmh = clampFinite(Math.round(data.windSpeedKmh), 0, 60);
        if (isFiniteNumber(data.cloudCover)) state.cloudCover = clampFinite(Math.round(data.cloudCover), 0, 100);
        if (typeof data.isDay === 'boolean') state.isDay = data.isDay;
        if (data.viewMode === 'pace' || data.viewMode === 'speed') state.viewMode = data.viewMode;
        if (isFiniteNumber(data.splitDistance) && data.splitDistance > 0 && data.splitDistance <= 50000) {
          state.splitDistance = data.splitDistance;
        }
        if (data.activeTab === 'config' || data.activeTab === 'paces' || data.activeTab === 'insights') {
          state.activeTab = data.activeTab;
        }
        if (data.unit === 'metric' || data.unit === 'imperial') state.unit = data.unit;
        if (data.heatTolerance === 'low' || data.heatTolerance === 'medium' || data.heatTolerance === 'high') {
          state.heatTolerance = data.heatTolerance;
        }
        if (['easy', 'long', 'marathon', 'threshold', 'intervals'].includes(data.selectedWorkout)) {
          state.selectedWorkout = data.selectedWorkout;
        }
        if (data.airQualityIndex === null || (isFiniteNumber(data.airQualityIndex) && data.airQualityIndex >= 0)) {
          state.airQualityIndex = data.airQualityIndex === null ? null : Math.round(data.airQualityIndex);
        }
        if (typeof data.locationName === 'string') state.locationName = data.locationName;
        loaded = true;
      }
    }

    const savedScenarios = localStorage.getItem(SCENARIOS_KEY);
    if (savedScenarios) {
      const parsed = JSON.parse(savedScenarios);
      if (Array.isArray(parsed)) {
        state.scenarios = parsed.filter(isValidSavedScenario).slice(0, MAX_SCENARIOS);
      }
    }

    const savedCities = localStorage.getItem(RECENT_CITIES_KEY);
    if (savedCities) {
      const parsed = JSON.parse(savedCities);
      if (Array.isArray(parsed)) {
        state.recentCities = parsed.filter(isValidSavedCity).slice(0, MAX_RECENT_CITIES);
      }
    }
  } catch (e) {
    console.error('Error loading state', e);
  }
  return loaded;
}

// Compact URL query encoding/decoding for shareable links
export function encodeStateToQuery(state: AppState): string {
  const params = new URLSearchParams();
  const totalSeconds = state.hours * 3600 + state.minutes * 60 + state.seconds;
  params.set('d', String(Math.round(state.distanceMeters)));
  if (totalSeconds > 0) params.set('t', String(totalSeconds));
  params.set('tc', String(state.temperatureC));
  params.set('rh', String(state.relativeHumidity));
  params.set('w', String(state.windSpeedKmh));
  params.set('c', String(state.cloudCover));
  params.set('u', state.unit === 'imperial' ? 'i' : 'm');
  params.set('tol', state.heatTolerance === 'low' ? 'l' : state.heatTolerance === 'high' ? 'h' : 'm');
  if (state.airQualityIndex != null) params.set('aqi', String(state.airQualityIndex));
  return `?${params.toString()}`;
}

export function applyQueryToState(search: string, state: AppState): boolean {
  if (!search || search.length <= 1) return false;
  const params = new URLSearchParams(search);
  let applied = false;

  const d = Number(params.get('d'));
  if (params.has('d') && Number.isFinite(d) && d > 0 && d <= 500000) {
    state.distanceMeters = d;
    applied = true;
  }

  const t = Number(params.get('t'));
  if (params.has('t') && Number.isFinite(t) && t >= 0 && t < 360000) {
    const secs = Math.round(t);
    state.hours = Math.floor(secs / 3600);
    state.minutes = Math.floor((secs % 3600) / 60);
    state.seconds = secs % 60;
    applied = true;
  }

  const tc = Number(params.get('tc'));
  if (params.has('tc') && Number.isFinite(tc)) {
    state.temperatureC = Math.max(0, Math.min(50, Math.round(tc)));
    applied = true;
  }

  const rh = Number(params.get('rh'));
  if (params.has('rh') && Number.isFinite(rh)) {
    state.relativeHumidity = Math.max(10, Math.min(100, Math.round(rh)));
    applied = true;
  }

  const w = Number(params.get('w'));
  if (params.has('w') && Number.isFinite(w)) {
    state.windSpeedKmh = Math.max(0, Math.min(60, Math.round(w)));
    applied = true;
  }

  const c = Number(params.get('c'));
  if (params.has('c') && Number.isFinite(c)) {
    state.cloudCover = Math.max(0, Math.min(100, Math.round(c)));
    applied = true;
  }

  const u = params.get('u');
  if (u === 'i' || u === 'imperial') { state.unit = 'imperial'; applied = true; }
  else if (u === 'm' || u === 'metric') { state.unit = 'metric'; applied = true; }

  const tol = params.get('tol');
  if (tol === 'l' || tol === 'low') { state.heatTolerance = 'low'; applied = true; }
  else if (tol === 'h' || tol === 'high') { state.heatTolerance = 'high'; applied = true; }
  else if (tol === 'm' || tol === 'medium') { state.heatTolerance = 'medium'; applied = true; }

  const aqi = Number(params.get('aqi'));
  if (params.has('aqi') && Number.isFinite(aqi) && aqi >= 0) {
    state.airQualityIndex = Math.round(aqi);
    applied = true;
  }

  return applied;
}

export function createScenarioSnapshot(state: AppState, customLabel?: string): SavedScenario {
  const weather = calculateEnvironmentalLoad(
    state.temperatureC,
    state.relativeHumidity,
    state.windSpeedKmh,
    state.cloudCover,
    state.isDay
  );
  const totalSeconds = state.hours * 3600 + state.minutes * 60 + state.seconds;
  const hasPerf = state.distanceMeters > 0 && totalSeconds > 0;
  let vdot: number | null = null;
  let equiv5kSec: number | null = null;
  let equiv10kSec: number | null = null;
  let equivHalfSec: number | null = null;
  let equivFullSec: number | null = null;
  let easyPaceSecKm: number | null = null;
  let thresholdPaceSecKm: number | null = null;

  if (hasPerf) {
    vdot = calculateVDOT(state.distanceMeters, totalSeconds / 60);
    equiv5kSec = getEquivTimeForVDOT(vdot, 5000) * 60 * getDistancePaceMultiplier(weather.m_pace, 5000);
    equiv10kSec = getEquivTimeForVDOT(vdot, 10000) * 60 * getDistancePaceMultiplier(weather.m_pace, 10000);
    equivHalfSec = getEquivTimeForVDOT(vdot, 21097.5) * 60 * getDistancePaceMultiplier(weather.m_pace, 21097.5);
    equivFullSec = getEquivTimeForVDOT(vdot, 42195) * 60 * getDistancePaceMultiplier(weather.m_pace, 42195);
    const zones = computeTrainingZones(vdot, weather.m_pace);
    easyPaceSecKm = zones[0]?.adjAvg ?? null;
    thresholdPaceSecKm = zones[2]?.adjAvg ?? null;
  }

  const label =
    customLabel ||
    (state.locationName
      ? `${state.locationName.split(',')[0]} (${state.temperatureC}°C, ${state.relativeHumidity}%)`
      : `${state.temperatureC}°C / ${state.relativeHumidity}% RH`);

  return {
    id: `sc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    label,
    createdAt: Date.now(),
    temperatureC: state.temperatureC,
    relativeHumidity: state.relativeHumidity,
    windSpeedKmh: state.windSpeedKmh,
    cloudCover: state.cloudCover,
    isDay: state.isDay,
    airQualityIndex: state.airQualityIndex,
    els: weather.els,
    category: weather.category,
    color: weather.color,
    m_pace: weather.m_pace,
    vdot,
    equiv5kSec,
    equiv10kSec,
    equivHalfSec,
    equivFullSec,
    easyPaceSecKm,
    thresholdPaceSecKm
  };
}

export function addRecentCity(state: AppState, city: SavedCity): void {
  const filtered = state.recentCities.filter(c => c.name.toLowerCase() !== city.name.toLowerCase());
  state.recentCities = [city, ...filtered].slice(0, MAX_RECENT_CITIES);
}
