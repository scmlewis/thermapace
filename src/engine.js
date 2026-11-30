// Core calculation engine — extracted for testing
// These functions are the mathematical foundation of ThermaPace
//
// ENVIRONMENTAL LOAD SCORE (ELS) — 0 to 100
//
// Methodology: humidity-dominant model inspired by WBGT (Wet Bulb Globe
// Temperature), the international standard for athletic heat stress used
// by OSHA, NCAA, ACSM, and World Athletics.  WBGT weights humidity at
// 70%, solar+wind at ~20%, and dry-bulb temperature at ~10%.  We adapt
// these proportions for a running decision engine that needs finer
// granularity than a simple safety flag.
//
// Components:
//   Humidity  0-50   Dew-point driven — the dominant factor in how
//                     effectively the body can cool itself via sweating.
//   Heat      0-30   Air temperature contribution — important but
//                     secondary to humidity's effect on evaporative cooling.
//   Solar     0-10   Clear-sky radiation load — modified by cloud cover.
//                     Matters most when it's already hot and humid.
//   Wind      0-10   Cooling benefit (subtracted) — convective heat
//                     loss.  Real but with diminishing returns.
//
// Category thresholds are calibrated against WBGT research on marathon
// performance (Ely et al. 2007) and ACSM activity-restriction flags.

export function calculateEnvironmentalLoad(tempC, rh, windSpeedKmh, cloudCover) {
  // Dew point (Magnus-Tetens)
  const gamma = (17.625 * tempC) / (243.04 + tempC) + Math.log(rh / 100);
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

  // Solar Load (0-10): clear-sky radiation
  const cloud = cloudCover != null ? cloudCover : 50;
  const solar = Math.round(((100 - cloud) / 100) * 10);

  // Wind Benefit (0-10): convective cooling (subtracted)
  const wind = Math.min(10, Math.max(0, (windSpeedKmh || 0) * 0.5));

  // Total ELS
  const els = Math.round(Math.max(0, Math.min(100, humidity + heat + solar - wind)));

  let category, color;
  if (els <= 20)       { category = 'Ideal';       color = 'emerald'; }
  else if (els <= 40)  { category = 'Warm';        color = 'cyan'; }
  else if (els <= 60)  { category = 'Demanding';   color = 'amber'; }
  else if (els <= 80)  { category = 'High Stress'; color = 'orange'; }
  else                 { category = 'Extreme';     color = 'rose'; }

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

  return { els, category, color, heat: Math.round(heat), humidity: Math.round(humidity), wind: Math.round(wind), solar, t_dp, m_pace };
}

export const TRAINING_TYPES = [
  { id: 'easy',      name: 'Easy Run',           sensitivity: 0.6, maxELS: 85, icon: 'heart' },
  { id: 'long',      name: 'Long Run',           sensitivity: 0.8, maxELS: 75, icon: 'route' },
  { id: 'marathon',  name: 'Marathon Pace',      sensitivity: 0.9, maxELS: 65, icon: 'timer' },
  { id: 'threshold', name: 'Threshold Workout',  sensitivity: 1.0, maxELS: 55, icon: 'zap' },
  { id: 'intervals', name: 'Interval Training',  sensitivity: 1.2, maxELS: 45, icon: 'flame' }
];

export function getRecommendation(els, trainingType, heatTolerance) {
  const config = TRAINING_TYPES.find(t => t.id === trainingType);
  if (!config) return 'acceptable';
  const tolShift = heatTolerance === 'low' ? -8 : heatTolerance === 'high' ? 8 : 0;
  const adjustedMax = config.maxELS + tolShift;
  if (els <= adjustedMax * 0.55) return 'recommended';
  if (els <= adjustedMax * 0.75) return 'acceptable';
  if (els <= adjustedMax) return 'modify';
  return 'avoid';
}

export function getConfidence(els, trainingType) {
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
// Returns a pace multiplier: 1 + (m_pace - 1) * weight, rounded to 4 decimals.
// Anchors interpolate linearly; values clamp at both ends.
export function getDistancePaceMultiplier(m_pace, distanceMeters) {
  const anchors = [
    { d: 5000, w: 0.5 },
    { d: 10000, w: 0.7 },
    { d: 21097.5, w: 0.9 },
    { d: 42195, w: 1.15 }
  ];
  let weight;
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
export function getVO2Cost(v) {
  return -4.60 + 0.182258 * v + 0.000104 * v * v;
}

// Drop Factor g = 0.2989558 * e^(-0.1932605 * t) + 0.1894393 * e^(-0.012778 * t) + 0.8
export function getDropFactor(t) {
  return 0.2989558 * Math.exp(-0.1932605 * t) + 0.1894393 * Math.exp(-0.012778 * t) + 0.8;
}

// Reverse VDOT to speed (velocity in m/min)
// Solve: 0.000104 * v^2 + 0.182258 * v - (4.60 + VO2) = 0
export function getVelocityFromVO2(vo2) {
  const a = 0.000104;
  const b = 0.182258;
  const c = -(4.60 + vo2);
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return 0;
  return (-b + Math.sqrt(discriminant)) / (2 * a);
}

// Dynamic Binary Search for Equivalent Times given VDOT
export function getEquivTimeForVDOT(vdot, distanceMeters) {
  let tMin = 0.5; // 30s minimum
  let tMax = 600.0; // 10h maximum
  
  for (let i = 0; i < 25; i++) {
    const t = (tMin + tMax) / 2;
    const v = distanceMeters / t;
    const vo2 = getVO2Cost(v);
    const g = getDropFactor(t);
    const computedVDOT = vo2 / g;
    
    if (computedVDOT > vdot) {
      tMin = t; // too fast, needs longer time
    } else {
      tMax = t; // too slow, needs shorter time
    }
  }
  return (tMin + tMax) / 2;
}

// Calculated VDOT from a race result. Same formula the app uses for the
// training-zone table: VO2 cost of the average velocity, divided by the
// time-dependent drop factor.
export function calculateVDOT(distanceMeters, totalMinutes) {
  const velocityMPerMin = distanceMeters / totalMinutes;
  return getVO2Cost(velocityMPerMin) / getDropFactor(totalMinutes);
}

// Mid-point of the Easy (E) zone in sec/km, using the same zone bounds and
// conversion as the training-zone table. Returns null when VDOT is unusable.
export function getEasyPaceSecPerKm(vdot) {
  if (!Number.isFinite(vdot) || vdot <= 0) return null;
  const velMin = getVelocityFromVO2(0.59 * vdot);
  const velMax = getVelocityFromVO2(0.74 * vdot);
  if (!(velMin > 0) || !(velMax > 0)) return null;
  const paceMin = (1000 / velMin) * 60; // slower end
  const paceMax = (1000 / velMax) * 60; // faster end
  return (paceMin + paceMax) / 2;
}

// Actionable advice for the current conditions.
// The pace adjustment scales with the runner's own easy pace, so a 4:00/km
// runner and a 6:00/km runner get proportionate advice. When no race time
// has been entered (no pace known), it falls back to a percentage.
export function generateActions(els, m_pace, trainingType, recommendation, easyPaceSecPerKm, unitSystem) {
  const actions = [];
  const isMetric = unitSystem !== 'imperial';
  const conversion = isMetric ? 1.0 : 1.609344;
  const unit = isMetric ? 'sec/km' : 'sec/mi';
  const label = trainingType === 'your workout' ? 'pace' : `${trainingType} pace`;

  if (recommendation === 'modify') {
    if (Number.isFinite(easyPaceSecPerKm) && easyPaceSecPerKm > 0) {
      const shift = Math.round(easyPaceSecPerKm * (m_pace - 1) * conversion);
      actions.push({ text: `Slow your ${label} by +${shift} ${unit}`, type: 'pace' });
    } else {
      const pct = Math.round((m_pace - 1) * 100);
      actions.push({ text: `Slow your ${label} by about ${pct}%`, type: 'pace' });
    }
  }
  if (recommendation === 'avoid') {
    actions.push({ text: `Swap ${trainingType} to an Easy Run today. Resume tomorrow if conditions improve.`, type: 'swap' });
  }
  if (els > 30) {
    actions.push({ text: 'Increase fluid intake by 500ml during run', type: 'hydration' });
  }
  if (els > 50) {
    actions.push({ text: 'Run early morning or late evening when temperatures drop', type: 'timing' });
  }
  if (els > 65) {
    actions.push({ text: 'Cap workout at 45 minutes maximum', type: 'duration' });
  }
  return actions;
}
