import { describe, it, expect } from 'vitest';
import { getAQICategory, getAQIHealthNote } from '../src/format.js';

describe('getAQICategory', () => {
  it('returns unavailable for null', () => {
    expect(getAQICategory(null)).toEqual({ category: 'AQI unavailable', color: 'text-slate-400' });
  });

  it('returns unavailable for undefined', () => {
    expect(getAQICategory(undefined)).toEqual({ category: 'AQI unavailable', color: 'text-slate-400' });
  });

  it('returns Good for AQI 0', () => {
    expect(getAQICategory(0)).toEqual({ category: 'Good', color: 'text-emerald-400' });
  });

  it('returns Good for AQI 50', () => {
    expect(getAQICategory(50)).toEqual({ category: 'Good', color: 'text-emerald-400' });
  });

  it('returns Moderate for AQI 51', () => {
    expect(getAQICategory(51)).toEqual({ category: 'Moderate', color: 'text-yellow-400' });
  });

  it('returns Moderate for AQI 100', () => {
    expect(getAQICategory(100)).toEqual({ category: 'Moderate', color: 'text-yellow-400' });
  });

  it('returns Unhealthy for Sensitive for AQI 101', () => {
    expect(getAQICategory(101)).toEqual({ category: 'Unhealthy for Sensitive', color: 'text-orange-400' });
  });

  it('returns Unhealthy for Sensitive for AQI 150', () => {
    expect(getAQICategory(150)).toEqual({ category: 'Unhealthy for Sensitive', color: 'text-orange-400' });
  });

  it('returns Unhealthy for AQI 151', () => {
    expect(getAQICategory(151)).toEqual({ category: 'Unhealthy', color: 'text-red-400' });
  });

  it('returns Unhealthy for AQI 200', () => {
    expect(getAQICategory(200)).toEqual({ category: 'Unhealthy', color: 'text-red-400' });
  });

  it('returns Very Unhealthy for AQI 201', () => {
    expect(getAQICategory(201)).toEqual({ category: 'Very Unhealthy', color: 'text-purple-400' });
  });

  it('returns Very Unhealthy for AQI 300', () => {
    expect(getAQICategory(300)).toEqual({ category: 'Very Unhealthy', color: 'text-purple-400' });
  });

  it('returns Hazardous for AQI 301', () => {
    expect(getAQICategory(301)).toEqual({ category: 'Hazardous', color: 'text-rose-500' });
  });

  it('returns Hazardous for AQI 500', () => {
    expect(getAQICategory(500)).toEqual({ category: 'Hazardous', color: 'text-rose-500' });
  });
});

describe('getAQIHealthNote', () => {
  it('returns empty for null', () => {
    expect(getAQIHealthNote(null)).toBe('');
  });

  it('returns empty for undefined', () => {
    expect(getAQIHealthNote(undefined)).toBe('');
  });

  it('returns safe note for AQI 0', () => {
    expect(getAQIHealthNote(0)).toBe('Safe for all training');
  });

  it('returns safe note for AQI 50', () => {
    expect(getAQIHealthNote(50)).toBe('Safe for all training');
  });

  it('returns generally safe for AQI 51', () => {
    expect(getAQIHealthNote(51)).toBe('Generally safe');
  });

  it('returns generally safe for AQI 100', () => {
    expect(getAQIHealthNote(100)).toBe('Generally safe');
  });

  it('returns sensitive groups caution for AQI 101', () => {
    expect(getAQIHealthNote(101)).toBe('Sensitive groups caution');
  });

  it('returns sensitive groups caution for AQI 150', () => {
    expect(getAQIHealthNote(150)).toBe('Sensitive groups caution');
  });

  it('returns reduce intensity for AQI 151', () => {
    expect(getAQIHealthNote(151)).toBe('Reduce intensity');
  });

  it('returns reduce intensity for AQI 200', () => {
    expect(getAQIHealthNote(200)).toBe('Reduce intensity');
  });

  it('returns avoid outdoor training for AQI 201', () => {
    expect(getAQIHealthNote(201)).toBe('Avoid outdoor training');
  });

  it('returns avoid outdoor training for AQI 300', () => {
    expect(getAQIHealthNote(300)).toBe('Avoid outdoor training');
  });

  it('returns stay indoors for AQI 301', () => {
    expect(getAQIHealthNote(301)).toBe('Stay indoors');
  });

  it('returns stay indoors for AQI 500', () => {
    expect(getAQIHealthNote(500)).toBe('Stay indoors');
  });
});
