import { describe, it, expect } from 'vitest';
import { generateActions } from '../src/engine.js';
import { getRunnerLevel } from '../src/format.js';

describe('generateActions', () => {
  it('returns empty array for low ELS with recommended action', () => {
    const actions = generateActions(15, 1.0, 'easy', 'recommended', 300, 'metric');
    expect(actions).toEqual([]);
  });

  it('includes pace action for modify recommendation', () => {
    const actions = generateActions(40, 1.05, 'marathon', 'modify', 300, 'metric');
    const paceAction = actions.find(a => a.type === 'pace');
    expect(paceAction).toBeDefined();
    expect(paceAction.text).toContain('Slow your marathon pace');
    expect(paceAction.text).toContain('sec/km');
  });

  it('converts pace shift to miles for imperial unit', () => {
    const actions = generateActions(40, 1.05, 'threshold', 'modify', 300, 'imperial');
    const paceAction = actions.find(a => a.type === 'pace');
    expect(paceAction.text).toContain('sec/mi');
  });

  it('includes swap action for avoid recommendation', () => {
    const actions = generateActions(80, 1.2, 'intervals', 'avoid', 300, 'metric');
    const swapAction = actions.find(a => a.type === 'swap');
    expect(swapAction).toBeDefined();
    expect(swapAction.text).toContain('Swap intervals to an Easy Run');
  });

  it('includes hydration when ELS > 30', () => {
    const actions = generateActions(35, 1.0, 'easy', 'recommended', 300, 'metric');
    expect(actions.some(a => a.type === 'hydration')).toBe(true);
  });

  it('excludes hydration when ELS <= 30', () => {
    const actions = generateActions(25, 1.0, 'easy', 'recommended', 300, 'metric');
    expect(actions.some(a => a.type === 'hydration')).toBe(false);
  });

  it('includes timing when ELS > 50', () => {
    const actions = generateActions(55, 1.0, 'easy', 'recommended', 300, 'metric');
    expect(actions.some(a => a.type === 'timing')).toBe(true);
  });

  it('includes duration when ELS > 65', () => {
    const actions = generateActions(70, 1.0, 'easy', 'recommended', 300, 'metric');
    expect(actions.some(a => a.type === 'duration')).toBe(true);
  });

  it('combines multiple actions for high ELS', () => {
    const actions = generateActions(75, 1.15, 'intervals', 'avoid', 300, 'metric');
    const types = actions.map(a => a.type);
    expect(types).toContain('swap');
    expect(types).toContain('hydration');
    expect(types).toContain('timing');
    expect(types).toContain('duration');
  });
});

describe('generateActions pace shift scales with the runner\'s own pace', () => {
  it('a faster easy pace gets a smaller absolute shift for the same weather penalty', () => {
    const fast = generateActions(60, 1.07, 'your workout', 'modify', 240, 'metric');
    const slow = generateActions(60, 1.07, 'your workout', 'modify', 360, 'metric');
    const shiftOf = (acts) => Number(acts.find(a => a.type === 'pace').text.match(/\+(\d+)/)[1]);
    expect(shiftOf(slow)).toBeGreaterThan(shiftOf(fast));
    // 7% of 240 s/km = 17 s, 7% of 360 s/km = 25 s
    expect(shiftOf(fast)).toBe(17);
    expect(shiftOf(slow)).toBe(25);
  });

  it('imperial conversion uses sec/mi on the scaled shift', () => {
    const acts = generateActions(60, 1.07, 'your workout', 'modify', 240, 'imperial');
    expect(acts.find(a => a.type === 'pace').text).toBe('Slow your pace by +27 sec/mi');
  });

  it('falls back to a percentage when no race time is known', () => {
    const acts = generateActions(60, 1.07, 'your workout', 'modify', null, 'metric');
    expect(acts.find(a => a.type === 'pace').text).toBe('Slow your pace by about 7%');
  });

  it('does not render "your your workout"', () => {
    const acts = generateActions(60, 1.07, 'your workout', 'modify', 300, 'metric');
    expect(acts.find(a => a.type === 'pace').text).not.toContain('your your');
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
