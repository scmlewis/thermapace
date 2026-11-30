// Presentation helpers: pace/duration formatting, AQI labels, runner levels.
// Pure functions extracted from index.html so the shipped app and the tests share one source.

export function getAQICategory(aqi) {
  if (aqi === null || aqi === undefined) return { category: 'AQI unavailable', color: 'text-slate-400' };
  if (aqi <= 50) return { category: 'Good', color: 'text-emerald-400' };
  if (aqi <= 100) return { category: 'Moderate', color: 'text-yellow-400' };
  if (aqi <= 150) return { category: 'Unhealthy for Sensitive', color: 'text-orange-400' };
  if (aqi <= 200) return { category: 'Unhealthy', color: 'text-red-400' };
  if (aqi <= 300) return { category: 'Very Unhealthy', color: 'text-purple-400' };
  return { category: 'Hazardous', color: 'text-rose-500' };
}

export function getAQIHealthNote(aqi) {
  if (aqi === null || aqi === undefined) return '';
  if (aqi <= 50) return 'Safe for all training';
  if (aqi <= 100) return 'Generally safe';
  if (aqi <= 150) return 'Sensitive groups caution';
  if (aqi <= 200) return 'Reduce intensity';
  if (aqi <= 300) return 'Avoid outdoor training';
  return 'Stay indoors';
}


// Runner Levels classifications based on VDOT score
export function getRunnerLevel(vdot) {
  if (vdot < 35) return { name: "Beginner", desc: "Building general conditioning and aerobic foundations." };
  if (vdot < 45) return { name: "Intermediate / Recreational", desc: "Healthy fitness profile, participating in regional races." };
  if (vdot < 55) return { name: "Advanced Local Racer", desc: "High cardiovascular fitness. Highly structured training profiles." };
  if (vdot < 65) return { name: "Regional Class Competitor", desc: "Substantial training logs, competitive age group racer." };
  if (vdot < 75) return { name: "National / Elite Candidate", desc: "Exceptional aerobic capacities. Competing on regional & national podiums." };
  return { name: "International Elite / Olympic Tier", desc: "World-class physiology, extreme running economy efficiency." };
}

// Pace conversion formatting helpers
export function paceToMileFormattedString(secPerKm) {
  if (isNaN(secPerKm) || !isFinite(secPerKm) || secPerKm <= 0) return "--:--";
  const secPerMile = secPerKm * 1.609344;
  let min = Math.floor(secPerMile / 60);
  let sec = Math.round(secPerMile % 60);
  if (sec === 60) { sec = 0; min++; }
  return `${min}:${sec.toString().padStart(2, '0')} /mi`;
}

export function formatPaceNoUnit(secPerKm, targetUnit) {
  if (isNaN(secPerKm) || !isFinite(secPerKm) || secPerKm <= 0) return "--:--";
  if (targetUnit === 'metric') {
    let min = Math.floor(secPerKm / 60);
    let sec = Math.round(secPerKm % 60);
    if (sec === 60) { sec = 0; min++; }
    return `${min}:${sec.toString().padStart(2, '0')}`;
  } else {
    const secPerMile = secPerKm * 1.609344;
    let min = Math.floor(secPerMile / 60);
    let sec = Math.round(secPerMile % 60);
    if (sec === 60) { sec = 0; min++; }
    return `${min}:${sec.toString().padStart(2, '0')}`;
  }
}

export function durationToFormattedTime(totalSeconds) {
  if (isNaN(totalSeconds) || !isFinite(totalSeconds) || totalSeconds <= 0) return "--:--";
  const hours = Math.floor(totalSeconds / 3600);
  const remSecs = totalSeconds % 3600;
  let minutes = Math.floor(remSecs / 60);
  let seconds = Math.round(remSecs % 60);
  if (seconds === 60) { seconds = 0; minutes++; }
  
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

// Respect the OS "reduce motion" setting for JS-driven animations
