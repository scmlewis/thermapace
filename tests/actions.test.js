import { describe, it, expect } from 'vitest';

// Action generation and runner level functions extracted from index.html

function generateActions(els, m_pace, trainingType, recommendation, unit) {
  const actions = [];
  const conversion = unit === 'metric' ? 1.0 : 1.609344;
  const unitLabel = unit === 'metric' ? 'sec/km' : 'sec/mi';

  if (recommendation === 'modify') {
    const shift = Math.round((m_pace - 1) * 300 * conversion);
    actions.push({ text: `Slow your ${trainingType} pace by +${shift} ${unitLabel}`, type: 'pace' });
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

function getRunnerLevel(vdot) {
  if (vdot < 35) return { name: 'Beginner', desc: 'Building general conditioning and aerobic foundations.' };
  if (vdot < 45) return { name: 'Intermediate / Recreational', desc: 'Healthy fitness profile, participating in regional races.' };
  if (vdot < 55) return { name: 'Advanced Local Racer', desc: 'High cardiovascular fitness. Highly structured training profiles.' };
  if (vdot < 65) return { name: 'Regional Class Competitor', desc: 'Substantial training logs, competitive age group racer.' };
  if (vdot < 75) return { name: 'National / Elite Candidate', desc: 'Exceptional aerobic capacities. Competing on regional & national podiums.' };
  return { name: 'International Elite / Olympic Tier', desc: 'World-class physiology, extreme running economy efficiency.' };
}

describe('generateActions', () => {
  it('returns empty array for low ELS with recommended action', () => {
    const actions = generateActions(15, 1.0, 'easy', 'recommended', 'metric');
    expect(actions).toEqual([]);
  });

  it('includes pace action for modify recommendation', () => {
    const actions = generateActions(40, 1.05, 'marathon', 'modify', 'metric');
    const paceAction = actions.find(a => a.type === 'pace');
    expect(paceAction).toBeDefined();
    expect(paceAction.text).toContain('Slow your marathon pace');
    expect(paceAction.text).toContain('sec/km');
  });

  it('converts pace shift to miles for imperial unit', () => {
    const actions = generateActions(40, 1.05, 'threshold', 'modify', 'imperial');
    const paceAction = actions.find(a => a.type === 'pace');
    expect(paceAction.text).toContain('sec/mi');
  });

  it('includes swap action for avoid recommendation', () => {
    const actions = generateActions(80, 1.2, 'intervals', 'avoid', 'metric');
    const swapAction = actions.find(a => a.type === 'swap');
    expect(swapAction).toBeDefined();
    expect(swapAction.text).toContain('Swap intervals to an Easy Run');
  });

  it('includes hydration when ELS > 30', () => {
    const actions = generateActions(35, 1.0, 'easy', 'recommended', 'metric');
    expect(actions.some(a => a.type === 'hydration')).toBe(true);
  });

  it('excludes hydration when ELS <= 30', () => {
    const actions = generateActions(25, 1.0, 'easy', 'recommended', 'metric');
    expect(actions.some(a => a.type === 'hydration')).toBe(false);
  });

  it('includes timing when ELS > 50', () => {
    const actions = generateActions(55, 1.0, 'easy', 'recommended', 'metric');
    expect(actions.some(a => a.type === 'timing')).toBe(true);
  });

  it('includes duration when ELS > 65', () => {
    const actions = generateActions(70, 1.0, 'easy', 'recommended', 'metric');
    expect(actions.some(a => a.type === 'duration')).toBe(true);
  });

  it('combines multiple actions for high ELS', () => {
    const actions = generateActions(75, 1.15, 'intervals', 'avoid', 'metric');
    const types = actions.map(a => a.type);
    expect(types).toContain('swap');
    expect(types).toContain('hydration');
    expect(types).toContain('timing');
    expect(types).toContain('duration');
  });
});

describe('getRunnerLevel', () => {
  it('returns Beginner for low VDOT', () => {
    expect(getRunnerLevel(30).name).toBe('Beginner');
  });

  it('returns Beginner at boundary (34)', () => {
    expect(getRunnerLevel(34).name).toBe('Beginner');
  });

  it('returns Intermediate at boundary (35)', () => {
    expect(getRunnerLevel(35).name).toBe('Intermediate / Recreational');
  });

  it('returns Advanced Local Racer below boundary (54)', () => {
    expect(getRunnerLevel(54).name).toBe('Advanced Local Racer');
  });

  it('returns Regional Class Competitor at boundary (55)', () => {
    expect(getRunnerLevel(55).name).toBe('Regional Class Competitor');
  });

  it('returns Regional Class Competitor below boundary (64)', () => {
    expect(getRunnerLevel(64).name).toBe('Regional Class Competitor');
  });

  it('returns National / Elite Candidate at boundary (65)', () => {
    expect(getRunnerLevel(65).name).toBe('National / Elite Candidate');
  });

  it('returns National / Elite Candidate below boundary (74)', () => {
    expect(getRunnerLevel(74).name).toBe('National / Elite Candidate');
  });

  it('returns International Elite at boundary (75)', () => {
    expect(getRunnerLevel(75).name).toBe('International Elite / Olympic Tier');
  });

  it('returns International Elite for very high VDOT', () => {
    expect(getRunnerLevel(85).name).toBe('International Elite / Olympic Tier');
  });

  it('always returns a name and description', () => {
    for (let v = 20; v <= 90; v += 5) {
      const level = getRunnerLevel(v);
      expect(level.name).toBeTruthy();
      expect(level.desc).toBeTruthy();
    }
  });
});
