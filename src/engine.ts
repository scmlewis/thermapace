// Core calculation engine — single source of truth for ThermaPace VDOT.
//
// ENVIRONMENTAL LOAD SCORE (ELS) — 0 to 100
//
// Methodology: humidity-dominant model inspired by WBGT (Wet Bulb Globe
// Temperature), the international standard for athletic heat stress used
// by OSHA, NCAA, ACSM, and World Athletics.
//
// Components:
//   Humidity  0-50   Dew-point driven — dominant factor in evaporative cooling.
//   Heat      0-30   Air temperature contribution.
//   Solar     0-10   Clear-sky radiation load — modified by cloud cover (0 at night).
//   Wind      0-10   Cooling benefit (subtracted) — convective heat loss.

export type ELSColor = 'emerald' | 'cyan' | 'amber' | 'orange' | 'rose';
export type ELSCategoryName = 'Ideal' | 'Warm' | 'Demanding' | 'High Stress' | 'Extreme';
export type HeatTolerance = 'low' | 'medium' | 'high';
export type UnitSystem = 'metric' | 'imperial';
export type ViewMode = 'pace' | 'speed';
export type TrainingTypeId = 'easy' | 'long' | 'marathon' | 'threshold' | 'intervals';
export type RecommendationLevel = 'recommended' | 'acceptable' | 'modify' | 'avoid';

export interface ELSCategoryInfo {
  category: ELSCategoryName;
  color: ELSColor;
}

export interface ELSResult extends ELSCategoryInfo {
  els: number;
  heat: number;
  humidity: number;
  wind: number;
  solar: number;
  t_dp: number;
  m_pace: number;
}

export interface TrainingTypeConfig {
  id: TrainingTypeId;
  name: string;
  sensitivity: number;
  maxELS: number;
  icon: string;
  zoneKey: string;
}

export interface TrainingZoneDefinition {
  id: 'e' | 'm' | 't' | 'i' | 'r';
  shortName: string;
  name: string;
  fullName: string;
  purpose: string;
  pMin: number;
  pMax: number;
  color: string;
}

export interface ComputedZone {
  def: TrainingZoneDefinition;
  baseMin: number; // sec/km (slower end)
  baseMax: number; // sec/km (faster end)
  adjMin: number;  // sec/km (weather-adjusted slower end)
  adjMax: number;  // sec/km (weather-adjusted faster end)
  baseAvg: number; // sec/km
  adjAvg: number;  // sec/km
  velMin: number;  // m/min
  velMax: number;  // m/min
}

export interface ActionItem {
  text: string;
  type: 'pace' | 'swap' | 'hydration' | 'timing' | 'duration' | 'aqi';
}

export interface ForecastHourly {
  time: string[];
  temperature_2m: number[];
  relative_humidity_2m: number[];
  wind_speed_10m?: number[];
  cloud_cover?: number[];
  is_day?: number[];
  us_aqi?: (number | null)[];
}

export interface ForecastHourSummary {
  index: number;
  hour: number;
  timeIso: string;
  tempC: number;
  rh: number;
  windKmh: number;
  cloudCover: number;
  isDay: boolean;
  aqi: number | null;
  elsResult: ELSResult;
  isPast: boolean;
  isNow: boolean;
}

export function getELSCategory(els: number): ELSCategoryInfo {
  if (els <= 20) return { category: 'Ideal', color: 'emerald' };
  if (els <= 40) return { category: 'Warm', color: 'cyan' };
  if (els <= 60) return { category: 'Demanding', color: 'amber' };
  if (els <= 80) return { category: 'High Stress', color: 'orange' };
  return { category: 'Extreme', color: 'rose' };
}

export function calculateEnvironmentalLoad(
  tempC: number,
  rh: number,
  windSpeedKmh: number = 0,
  cloudCover: number | null | undefined = 50,
  isDay: boolean | number = true
): ELSResult {
  // Dew point (Magnus-Tetens) — guard rh >= 1 to prevent Math.log(0) -> -Infinity
  const safeRh = Math.max(1, Math.min(100, rh));
  const gamma = (17.625 * tempC) / (243.04 + tempC) + Math.log(safeRh / 100);
  const t_dp = (243.04 * gamma) / (17.625 - gamma);

  // Humidity Score (0-50): dew-point contribution
  let humidity = 0;
  if (t_dp <= 10) humidity = 0;
  else if (t_dp <= 15) humidity = (t_dp - 10) * 2.0;
  else if (t_dp <= 20) humidity = 10 + (t_dp - 15) * 4.0;
  else if (t_dp <= 25) humidity = 30 + (t_dp - 20) * 3.0;
  else humidity = 45 + Math.min(5, (t_dp - 25) * 1.0);
  humidity = Math.min(50, Math.max(0, humidity));

  // Heat Score (0-30): air temperature contribution
  let heat = 0;
  if (tempC <= 10) heat = 0;
  else if (tempC <= 20) heat = (tempC - 10) * 0.5;
  else if (tempC <= 25) heat = 5 + (tempC - 20) * 1.0;
  else if (tempC <= 30) heat = 10 + (tempC - 25) * 2.0;
  else if (tempC <= 35) heat = 20 + (tempC - 30) * 2.0;
  else heat = 30;
  heat = Math.min(30, Math.max(0, heat));

  // Solar Load (0-10): clear-sky radiation (zero at night when isDay is false/0)
  const cloud = cloudCover != null ? cloudCover : 50;
  const solar = isDay === false || isDay === 0 ? 0 : Math.round(((100 - cloud) / 100) * 10);

  // Wind Benefit (0-10): convective cooling (subtracted)
  const wind = Math.min(10, Math.max(0, (windSpeedKmh || 0) * 0.5));

  // Total ELS
  const els = Math.round(Math.max(0, Math.min(100, humidity + heat + solar - wind)));

  const { category, color } = getELSCategory(els);

  let m_pace = 1.0;
  if (els <= 20) {
    m_pace = 1.0;
  } else if (els <= 40) {
    m_pace = 1.0 + 0.001 * (els - 20);
  } else if (els <= 60) {
    m_pace = 1.02 + 0.0025 * (els - 40);
  } else if (els <= 80) {
    m_pace = 1.07 + 0.004 * (els - 60);
  } else {
    m_pace = 1.15 + 0.005 * (els - 80);
  }

  return {
    els,
    category,
    color,
    heat: Math.round(heat),
    humidity: Math.round(humidity),
    wind: Math.round(wind),
    solar,
    t_dp,
    m_pace
  };
}

export const TRAINING_TYPES: TrainingTypeConfig[] = [
  { id: 'easy',      name: 'Easy Run',          sensitivity: 0.6, maxELS: 85, icon: 'heart', zoneKey: 'Easy (E) Pace' },
  { id: 'long',      name: 'Long Run',          sensitivity: 0.8, maxELS: 75, icon: 'route', zoneKey: 'Easy (E) Pace' },
  { id: 'marathon',  name: 'Marathon Pace',     sensitivity: 0.9, maxELS: 65, icon: 'timer', zoneKey: 'Marathon (M) Pace' },
  { id: 'threshold', name: 'Threshold Workout', sensitivity: 1.0, maxELS: 55, icon: 'zap',   zoneKey: 'Threshold (T) Pace' },
  { id: 'intervals', name: 'Interval Training', sensitivity: 1.2, maxELS: 45, icon: 'flame', zoneKey: 'Interval (I) Pace' }
];

export const TRAINING_ZONES: TrainingZoneDefinition[] = [
  {
    id: 'e',
    shortName: 'E-Pace',
    name: 'Easy (E) Pace',
    fullName: 'Easy (E)',
    purpose: 'Aerobic capacity, recovery, and cardiac muscular capillary density',
    pMin: 0.59,
    pMax: 0.74,
    color: '#6366f1'
  },
  {
    id: 'm',
    shortName: 'M-Pace',
    name: 'Marathon (M) Pace',
    fullName: 'Marathon (M)',
    purpose: 'Aerobic threshold development, marathon steady state race economy',
    pMin: 0.75,
    pMax: 0.84,
    color: '#14b8a6'
  },
  {
    id: 't',
    shortName: 'T-Pace',
    name: 'Threshold (T) Pace',
    fullName: 'Threshold (T)',
    purpose: 'Lactate threshold peak clearance, muscle endurance fatigue buffering',
    pMin: 0.83,
    pMax: 0.88,
    color: '#f59e0b'
  },
  {
    id: 'i',
    shortName: 'I-Pace',
    name: 'Interval (I) Pace',
    fullName: 'Interval (I)',
    purpose: 'VO2max expansion, running economy power output, fast aerobic power',
    pMin: 0.95,
    pMax: 1.0,
    color: '#f43f5e'
  },
  {
    id: 'r',
    shortName: 'R-Pace',
    name: 'Repetition (R) Pace',
    fullName: 'Repetition (R)',
    purpose: 'Anaerobic speed, neuromuscular turnover, and running form efficiency',
    pMin: 1.05,
    pMax: 1.1,
    color: '#a855f7'
  }
];

const REC_SEVERITY: RecommendationLevel[] = ['recommended', 'acceptable', 'modify', 'avoid'];

function worseRecommendation(a: RecommendationLevel, b: RecommendationLevel): RecommendationLevel {
  return REC_SEVERITY.indexOf(a) >= REC_SEVERITY.indexOf(b) ? a : b;
}

export function getRecommendation(
  els: number,
  trainingType: string,
  heatTolerance?: HeatTolerance | string,
  aqi?: number | null
): RecommendationLevel {
  const config = TRAINING_TYPES.find(t => t.id === trainingType);
  if (!config) return 'acceptable';
  const tolShift = heatTolerance === 'low' ? -8 : heatTolerance === 'high' ? 8 : 0;
  const adjustedMax = config.maxELS + tolShift;

  let thermalRec: RecommendationLevel;
  if (els <= adjustedMax * 0.55) thermalRec = 'recommended';
  else if (els <= adjustedMax * 0.75) thermalRec = 'acceptable';
  else if (els <= adjustedMax) thermalRec = 'modify';
  else thermalRec = 'avoid';

  if (aqi == null || !Number.isFinite(aqi)) return thermalRec;

  // Air quality safety overrides
  if (aqi > 200) return 'avoid';
  if (aqi > 150) return worseRecommendation(thermalRec, 'modify');
  if (aqi > 100 && (trainingType === 'threshold' || trainingType === 'intervals')) {
    return worseRecommendation(thermalRec, 'acceptable');
  }
  return thermalRec;
}

export function getRecommendationDetail(
  els: number,
  trainingType: TrainingTypeId,
  heatTolerance?: HeatTolerance,
  aqi?: number | null
): { level: RecommendationLevel; aqiOverride: boolean } {
  const thermalOnly = getRecommendation(els, trainingType, heatTolerance, null);
  const combined = getRecommendation(els, trainingType, heatTolerance, aqi);
  return {
    level: combined,
    aqiOverride: REC_SEVERITY.indexOf(combined) > REC_SEVERITY.indexOf(thermalOnly)
  };
}

export function getConfidence(els: number, trainingType: string): number {
  const config = TRAINING_TYPES.find(t => t.id === trainingType);
  if (!config) return 70;
  const max = config.maxELS;
  const ratio = els / max;
  // Only real decision boundaries count. A score of 0 (ideal) is not a
  // threshold, so it must not drag confidence down.
  const boundaries = [0.55, 0.75, 1.0];
  let minDist = 1;
  for (const b of boundaries) {
    minDist = Math.min(minDist, Math.abs(ratio - b));
  }
  return Math.min(95, Math.round(55 + minDist * 80));
}

// Distance-aware thermal degradation for RACE TIME predictions.
// Longer events spend more time in the heat, so they degrade more.
export function getDistancePaceMultiplier(m_pace: number, distanceMeters: number): number {
  const anchors = [
    { d: 5000, w: 0.5 },
    { d: 10000, w: 0.7 },
    { d: 21097.5, w: 0.9 },
    { d: 42195, w: 1.15 }
  ];
  let weight = anchors[0].w;
  if (distanceMeters <= anchors[0].d) {
    weight = anchors[0].w;
  } else if (distanceMeters >= anchors[anchors.length - 1].d) {
    weight = anchors[anchors.length - 1].w;
  } else {
    for (let i = 1; i < anchors.length; i++) {
      const a = anchors[i - 1];
      const b = anchors[i];
      if (distanceMeters <= b.d) {
        const t = (distanceMeters - a.d) / (b.d - a.d);
        weight = a.w + t * (b.w - a.w);
        break;
      }
    }
  }
  return Math.round((1 + (m_pace - 1) * weight) * 10000) / 10000;
}

// VDOT model (Jack Daniels)
export function getVO2Cost(v: number): number {
  return -4.6 + 0.182258 * v + 0.000104 * v * v;
}

// Drop Factor g = 0.2989558 * e^(-0.1932605 * t) + 0.1894393 * e^(-0.012778 * t) + 0.8
export function getDropFactor(t: number): number {
  return 0.2989558 * Math.exp(-0.1932605 * t) + 0.1894393 * Math.exp(-0.012778 * t) + 0.8;
}

// Reverse VDOT to speed (velocity in m/min)
export function getVelocityFromVO2(vo2: number): number {
  const a = 0.000104;
  const b = 0.182258;
  const c = -(4.6 + vo2);
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return 0;
  return (-b + Math.sqrt(discriminant)) / (2 * a);
}

// Dynamic Binary Search for Equivalent Times given VDOT
export function getEquivTimeForVDOT(vdot: number, distanceMeters: number): number {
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

export function calculateVDOT(distanceMeters: number, totalMinutes: number): number {
  const velocityMPerMin = distanceMeters / totalMinutes;
  return getVO2Cost(velocityMPerMin) / getDropFactor(totalMinutes);
}

export function getEasyPaceSecPerKm(vdot: number): number | null {
  if (!Number.isFinite(vdot) || vdot <= 0) return null;
  const velMin = getVelocityFromVO2(0.59 * vdot);
  const velMax = getVelocityFromVO2(0.74 * vdot);
  if (!(velMin > 0) || !(velMax > 0)) return null;
  const paceMin = (1000 / velMin) * 60;
  const paceMax = (1000 / velMax) * 60;
  return (paceMin + paceMax) / 2;
}

export function computeTrainingZones(vdot: number, m_pace: number): ComputedZone[] {
  return TRAINING_ZONES.map(def => {
    const velMin = getVelocityFromVO2(def.pMin * vdot);
    const velMax = getVelocityFromVO2(def.pMax * vdot);
    const baseMin = (1000 / velMin) * 60;
    const baseMax = (1000 / velMax) * 60;
    const adjMin = baseMin * m_pace;
    const adjMax = baseMax * m_pace;
    return {
      def,
      baseMin,
      baseMax,
      adjMin,
      adjMax,
      baseAvg: (baseMin + baseMax) / 2,
      adjAvg: (adjMin + adjMax) / 2,
      velMin,
      velMax
    };
  });
}

// Actionable advice for the current conditions.
export function generateActions(
  els: number,
  m_pace: number,
  trainingType: string,
  recommendation: RecommendationLevel | string,
  easyPaceSecPerKm?: number | null,
  unitSystem?: UnitSystem | string,
  aqi?: number | null
): ActionItem[] {
  const actions: ActionItem[] = [];
  const isMetric = unitSystem !== 'imperial';
  const conversion = isMetric ? 1.0 : 1.609344;
  const unit = isMetric ? 'sec/km' : 'sec/mi';
  const label = trainingType === 'your workout' ? 'pace' : `${trainingType} pace`;

  if (aqi != null && Number.isFinite(aqi)) {
    if (aqi > 200) {
      actions.push({ text: `Air quality is Very Unhealthy (AQI ${Math.round(aqi)}) — move training indoors.`, type: 'aqi' });
    } else if (aqi > 150) {
      actions.push({ text: `Unhealthy air quality (AQI ${Math.round(aqi)}) — shorten duration and reduce intensity.`, type: 'aqi' });
    }
  }

  if (recommendation === 'modify') {
    if (m_pace > 1.0) {
      if (easyPaceSecPerKm != null && Number.isFinite(easyPaceSecPerKm) && easyPaceSecPerKm > 0) {
        const shift = Math.round(easyPaceSecPerKm * (m_pace - 1) * conversion);
        actions.push({ text: `Slow your ${label} by +${shift} ${unit}`, type: 'pace' });
      } else {
        const pct = Math.round((m_pace - 1) * 100);
        actions.push({ text: `Slow your ${label} by about ${pct}%`, type: 'pace' });
      }
    }
  }
  if (recommendation === 'avoid') {
    actions.push({ text: `Swap ${trainingType} to an Easy Run today. Resume tomorrow if conditions improve.`, type: 'swap' });
  }
  if (els > 30) {
    actions.push({
      text: isMetric
        ? 'Increase fluid intake by 500ml during run'
        : 'Increase fluid intake by 16 oz (500ml) during run',
      type: 'hydration'
    });
  }
  if (els > 50) {
    actions.push({ text: 'Run early morning or late evening when temperatures drop', type: 'timing' });
  }
  if (els > 65) {
    actions.push({ text: 'Cap workout at 45 minutes maximum', type: 'duration' });
  }
  return actions;
}

// Parse local hour from an Open-Meteo ISO timestamp ("2026-08-06T14:00") without browser-TZ skew.
export function parseLocalHourFromIso(iso: string | null | undefined): number {
  if (!iso) return new Date().getHours();
  const match = iso.match(/T(\d{2}):/);
  if (match) return parseInt(match[1], 10);
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? new Date().getHours() : parsed.getHours();
}

export function buildForecastSummaries(
  hourly: ForecastHourly,
  currentHour: number
): ForecastHourSummary[] {
  const times = hourly.time || [];
  const temps = hourly.temperature_2m || [];
  const rhs = hourly.relative_humidity_2m || [];
  const winds = hourly.wind_speed_10m || [];
  const clouds = hourly.cloud_cover || [];
  const isDays = hourly.is_day || [];
  const aqis = hourly.us_aqi || [];

  const count = Math.min(times.length, 24);
  const summaries: ForecastHourSummary[] = [];

  for (let i = 0; i < count; i++) {
    const hour = parseLocalHourFromIso(times[i]);
    const tempC = Math.max(0, Math.min(50, Math.round(temps[i] ?? 15)));
    const rh = Math.max(10, Math.min(100, Math.round(rhs[i] ?? 50)));
    const windKmh = Math.max(0, Math.min(60, Math.round(winds[i] ?? 0)));
    const cloudCover = Math.max(0, Math.min(100, Math.round(clouds[i] != null ? clouds[i] : 50)));
    const isDay = isDays[i] !== undefined ? isDays[i] === 1 : (hour >= 6 && hour <= 19);
    const aqi = aqis[i] != null && Number.isFinite(aqis[i]!) ? Math.round(aqis[i]!) : null;
    const elsResult = calculateEnvironmentalLoad(tempC, rh, windKmh, cloudCover, isDay);

    summaries.push({
      index: i,
      hour,
      timeIso: times[i],
      tempC,
      rh,
      windKmh,
      cloudCover,
      isDay,
      aqi,
      elsResult,
      isPast: hour < currentHour,
      isNow: hour === currentHour
    });
  }

  return summaries;
}

export function findBestForecastHour(
  summaries: ForecastHourSummary[],
  runnableStartHour: number = 5,
  runnableEndHour: number = 21
): ForecastHourSummary | null {
  const upcoming = summaries.filter(s => !s.isPast);
  if (upcoming.length === 0) return summaries[summaries.length - 1] || null;

  const runnableUpcoming = upcoming.filter(s => s.hour >= runnableStartHour && s.hour <= runnableEndHour);
  const pool = runnableUpcoming.length > 0 ? runnableUpcoming : upcoming;

  return pool.reduce((best, item) => (item.elsResult.els < best.elsResult.els ? item : best), pool[0]);
}
