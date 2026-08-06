import { describe, it, expect } from 'vitest';

// Pace and duration formatting functions extracted from index.html

function paceToMileFormattedString(secPerKm) {
  if (isNaN(secPerKm) || !isFinite(secPerKm) || secPerKm <= 0) return '--:--';
  const secPerMile = secPerKm * 1.609344;
  let min = Math.floor(secPerMile / 60);
  let sec = Math.round(secPerMile % 60);
  if (sec === 60) { sec = 0; min++; }
  return `${min}:${sec.toString().padStart(2, '0')} /mi`;
}

function formatPaceNoUnit(secPerKm, targetUnit) {
  if (isNaN(secPerKm) || !isFinite(secPerKm) || secPerKm <= 0) return '--:--';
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

function durationToFormattedTime(totalSeconds) {
  if (isNaN(totalSeconds) || !isFinite(totalSeconds) || totalSeconds <= 0) return '--:--';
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

describe('paceToMileFormattedString', () => {
  it('returns --:-- for NaN', () => {
    expect(paceToMileFormattedString(NaN)).toBe('--:--');
  });

  it('returns --:-- for Infinity', () => {
    expect(paceToMileFormattedString(Infinity)).toBe('--:--');
  });

  it('returns --:-- for negative values', () => {
    expect(paceToMileFormattedString(-5)).toBe('--:--');
  });

  it('returns --:-- for zero', () => {
    expect(paceToMileFormattedString(0)).toBe('--:--');
  });

  it('converts 300 sec/km (5:00/km) to ~8:03/mi', () => {
    const result = paceToMileFormattedString(300);
    expect(result).toMatch(/8:0[0-9] \/mi/);
  });

  it('converts 240 sec/km (4:00/km) to ~6:26/mi', () => {
    const result = paceToMileFormattedString(240);
    expect(result).toMatch(/6:2[5-7] \/mi/);
  });

  it('includes /mi suffix', () => {
    expect(paceToMileFormattedString(300)).toContain('/mi');
  });

  it('pads seconds with leading zero', () => {
    // 300 sec/km = 482.8 sec/mi = 8:02.8 → 8:03
    const result = paceToMileFormattedString(300);
    expect(result).toMatch(/^\d+:\d{2} \/mi$/);
  });
});

describe('formatPaceNoUnit', () => {
  it('returns --:-- for NaN', () => {
    expect(formatPaceNoUnit(NaN, 'metric')).toBe('--:--');
  });

  it('returns --:-- for zero', () => {
    expect(formatPaceNoUnit(0, 'imperial')).toBe('--:--');
  });

  it('formats metric pace correctly', () => {
    // 300 sec/km = 5:00
    expect(formatPaceNoUnit(300, 'metric')).toBe('5:00');
  });

  it('formats imperial pace correctly', () => {
    // 300 sec/km * 1.609344 = 482.8 sec/mi = 8:02.8 → 8:03
    const result = formatPaceNoUnit(300, 'imperial');
    expect(result).toBe('8:03');
  });

  it('rounds seconds correctly', () => {
    // 270 sec/km = 4:30
    expect(formatPaceNoUnit(270, 'metric')).toBe('4:30');
  });

  it('handles second rollover (sec === 60)', () => {
    // 239.5 sec/km → rounds to 240 sec/km = 4:00
    const result = formatPaceNoUnit(239.5, 'metric');
    expect(result).toBe('4:00');
  });

  it('does not include unit suffix', () => {
    const result = formatPaceNoUnit(300, 'metric');
    expect(result).not.toContain('/km');
    expect(result).not.toContain('/mi');
  });
});

describe('durationToFormattedTime', () => {
  it('returns --:-- for NaN', () => {
    expect(durationToFormattedTime(NaN)).toBe('--:--');
  });

  it('returns --:-- for Infinity', () => {
    expect(durationToFormattedTime(Infinity)).toBe('--:--');
  });

  it('returns --:-- for zero', () => {
    expect(durationToFormattedTime(0)).toBe('--:--');
  });

  it('returns --:-- for negative', () => {
    expect(durationToFormattedTime(-10)).toBe('--:--');
  });

  it('formats minutes only', () => {
    expect(durationToFormattedTime(125)).toBe('2:05');
  });

  it('formats hours:minutes:seconds', () => {
    expect(durationToFormattedTime(3661)).toBe('1:01:01');
  });

  it('formats exactly one hour', () => {
    expect(durationToFormattedTime(3600)).toBe('1:00:00');
  });

  it('formats sub-minute durations', () => {
    expect(durationToFormattedTime(45)).toBe('0:45');
  });

  it('handles second rollover', () => {
    // 59.6 seconds → rounds to 60 → rollover
    expect(durationToFormattedTime(59.6)).toBe('1:00');
  });

  it('pads with leading zeros', () => {
    const result = durationToFormattedTime(3725); // 1:02:05
    expect(result).toBe('1:02:05');
  });
});
