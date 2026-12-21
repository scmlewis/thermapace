// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initApp } from '../src/main.js';

const here = dirname(fileURLToPath(import.meta.url));
const indexHtml = readFileSync(resolve(here, '..', 'index.html'), 'utf8');
const bodyMatch = indexHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
const bodyHtml = (bodyMatch ? bodyMatch[1] : '').replace(/<script[\s\S]*?<\/script>/gi, '');

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    clear() { store.clear(); },
    getItem(key: string) { return store.has(key) ? store.get(key)! : null; },
    key(index: number) { return Array.from(store.keys())[index] ?? null; },
    removeItem(key: string) { store.delete(key); },
    setItem(key: string, value: string) { store.set(key, String(value)); }
  };
}

describe('DOM Integration: ThermaPace v3 App', () => {
  beforeEach(() => {
    const memStorage = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', { value: memStorage, configurable: true, writable: true });
    Object.defineProperty(window, 'localStorage', { value: memStorage, configurable: true, writable: true });
    window.history.replaceState(null, '', '/thermapace/');
    document.body.innerHTML = bodyHtml;
  });

  it('lands race-time-less users on Coach tab with nudge banner visible', () => {
    const { state } = initApp();
    expect(state.activeTab).toBe('insights');
    expect(document.getElementById('tab-content-insights')?.classList.contains('hidden')).toBe(false);
    expect(document.getElementById('no-performance-nudge')?.classList.contains('hidden')).toBe(false);
    expect(document.getElementById('tab-insights')?.getAttribute('aria-selected')).toBe('true');
    expect(document.getElementById('tab-config')?.getAttribute('aria-selected')).toBe('false');
  });

  it('computes VDOT, 5 training zones, SVG chart, and Track Splits when entering a 20:00 5K', () => {
    const { state, recalculate, switchTab } = initApp();
    state.distanceMeters = 5000;
    state.minutes = 20;
    state.temperatureC = 28;
    state.relativeHumidity = 70;
    recalculate();
    switchTab('paces');

    const rows = document.querySelectorAll('#zones-table-body tr');
    expect(rows.length).toBe(5); // E, M, T, I, R
    expect(document.getElementById('zones-table-body')?.textContent).toContain('Repetition (R) Pace');

    const svg = document.querySelector('#pace-shift-chart svg[role="img"]');
    expect(svg).not.toBeNull();
    expect(document.getElementById('split-adj-r')?.textContent).not.toBe('--:--');
  });

  it('fixes the sec/sec/km copy bug in warm conditions (ELS 21-40)', () => {
    const { state, recalculate } = initApp();
    state.temperatureC = 26;
    state.relativeHumidity = 65;
    state.windSpeedKmh = 0;
    state.cloudCover = 50;
    recalculate();

    const pacingHtml = document.getElementById('coaching-pacing')?.textContent || '';
    expect(pacingHtml).not.toContain('sec/sec/');
  });

  it('synchronizes Metric -> Imperial across wind, temperature, distance helper, and pacing headers', () => {
    const { state, recalculate } = initApp();
    state.distanceMeters = 5000;
    state.minutes = 20;
    state.windSpeedKmh = 20;
    recalculate();

    const impBtn = document.querySelector<HTMLButtonElement>('header [data-unit="imperial"]');
    impBtn?.click();

    expect(state.unit).toBe('imperial');
    expect(document.getElementById('wind-display')?.textContent).toBe('12 mph');
    expect(document.getElementById('why-wind-val')?.textContent).toBe('12 mph');
    expect(document.getElementById('distance-helper')?.textContent).toContain('3.11 miles');
    expect(document.getElementById('th-baseline')?.textContent).toContain('(/mi)');
  });

  it('tailors Suggested Actions when selecting a different workout card', () => {
    const { state, recalculate } = initApp();
    state.temperatureC = 32;
    state.relativeHumidity = 75;
    recalculate();

    const intervalsCard = document.querySelector<HTMLButtonElement>(
      '#recommendations-grid button[data-workout="intervals"]'
    );
    intervalsCard?.click();

    expect(state.selectedWorkout).toBe('intervals');
    expect(document.getElementById('actions-workout-label')?.textContent).toBe('Interval Training');
    expect(document.getElementById('actions-list')?.textContent).toContain('Interval Training');
  });

  it('pins and removes scenarios in Scenario Comparison', () => {
    const { state } = initApp();
    state.distanceMeters = 5000;
    state.minutes = 20;

    document.getElementById('pin-scenario-btn')?.click();
    expect(state.scenarios.length).toBe(1);
    expect(document.getElementById('scenarios-section')?.classList.contains('hidden')).toBe(false);

    const removeBtn = document.querySelector<HTMLButtonElement>('[data-remove-scenario]');
    removeBtn?.click();
    expect(state.scenarios.length).toBe(0);
    expect(document.getElementById('scenarios-section')?.classList.contains('hidden')).toBe(true);
  });

  it('supports Reset with Undo toast', () => {
    const { state, recalculate } = initApp();
    state.temperatureC = 34;
    state.minutes = 22;
    recalculate();

    document.getElementById('reset-all-btn')?.click();
    expect(state.temperatureC).toBe(15);
    expect(state.minutes).toBe(0);

    const undoBtn = document.querySelector<HTMLButtonElement>('#toast-container button');
    expect(undoBtn?.textContent).toBe('Undo');
    undoBtn?.click();

    expect(state.temperatureC).toBe(34);
    expect(state.minutes).toBe(22);
  });

  it('updates ARIA aria-selected on tab switch and keyboard shortcuts', () => {
    initApp();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true }));
    expect(document.getElementById('tab-paces')?.getAttribute('aria-selected')).toBe('true');
    expect(document.getElementById('tab-insights')?.getAttribute('aria-selected')).toBe('false');
  });

  it('does not overwrite saved localStorage state when opening a shared link', () => {
    localStorage.setItem(
      'vdot_pace_state',
      JSON.stringify({ distanceMeters: 10000, hours: 0, minutes: 45, seconds: 0, temperatureC: 18 })
    );
    window.history.replaceState(null, '', '/thermapace/?d=5000&t=1200&tc=32');
    const { state } = initApp();

    // Shared link values are displayed
    expect(state.distanceMeters).toBe(5000);
    expect(state.temperatureC).toBe(32);

    // Saved personal state remains intact
    const saved = JSON.parse(localStorage.getItem('vdot_pace_state') || '{}');
    expect(saved.distanceMeters).toBe(10000);
    expect(saved.minutes).toBe(45);
    expect(saved.temperatureC).toBe(18);
  });

  it('renders scenario labels as plain text instead of HTML', () => {
    const { state, recalculate } = initApp();
    state.scenarios.push({
      id: 'sc_test',
      label: '<img src=x onerror="alert(1)">',
      createdAt: Date.now(),
      temperatureC: 25,
      relativeHumidity: 60,
      windSpeedKmh: 5,
      cloudCover: 50,
      isDay: true,
      airQualityIndex: null,
      els: 30,
      category: 'Warm',
      color: 'cyan',
      m_pace: 1.01,
      vdot: null,
      equiv5kSec: null,
      equiv10kSec: null,
      equivHalfSec: null,
      equivFullSec: null,
      easyPaceSecKm: null,
      thresholdPaceSecKm: null
    });
    recalculate();

    const grid = document.getElementById('scenarios-grid');
    expect(grid?.querySelector('img')).toBeNull();
    expect(grid?.textContent).toContain('<img src=x onerror="alert(1)">');
  });
});
