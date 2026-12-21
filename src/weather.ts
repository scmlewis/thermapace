// Unified Open-Meteo geocoding, weather forecast, and air quality client.
import { parseLocalHourFromIso, type ForecastHourly } from './engine.js';

export interface GeocodingCity {
  name: string;
  admin1?: string;
  country_code?: string;
  latitude: number;
  longitude: number;
  displayName: string;
}

export interface SyncedWeatherData {
  temperatureC: number;
  relativeHumidity: number;
  windSpeedKmh: number;
  cloudCover: number;
  isDay: boolean;
  airQualityIndex: number | null;
  forecast: ForecastHourly | null;
  currentHour: number;
  syncedAt: number;
}

const FETCH_TIMEOUT_MS = 10000;

async function fetchWithTimeout(
  url: string,
  externalSignal?: AbortSignal,
  timeoutMs: number = FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export function formatCityDisplayName(city: {
  name: string;
  admin1?: string;
  country_code?: string;
}): string {
  return (
    city.name +
    (city.admin1 ? `, ${city.admin1}` : '') +
    (city.country_code ? ` [${city.country_code.toUpperCase()}]` : '')
  );
}

export async function searchCities(query: string, signal?: AbortSignal): Promise<GeocodingCity[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const res = await fetchWithTimeout(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=5`,
    signal
  );
  if (res.status === 429) throw new Error('Rate limit reached — please wait a moment and retry');
  if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
  const data = await res.json();
  if (!Array.isArray(data.results)) return [];

  return data.results
    .filter(
      (c: any) =>
        c &&
        typeof c.name === 'string' &&
        typeof c.latitude === 'number' &&
        Number.isFinite(c.latitude) &&
        typeof c.longitude === 'number' &&
        Number.isFinite(c.longitude)
    )
    .map((c: any) => ({
      name: c.name,
      admin1: typeof c.admin1 === 'string' ? c.admin1 : undefined,
      country_code: typeof c.country_code === 'string' ? c.country_code : undefined,
      latitude: c.latitude,
      longitude: c.longitude,
      displayName: formatCityDisplayName(c)
    }));
}

export function parseWeatherPayload(weatherData: any, aqiData: any | null): SyncedWeatherData {
  if (!weatherData || !weatherData.current) {
    throw new Error('Weather data unavailable');
  }

  if (
    weatherData.current.temperature_2m == null ||
    weatherData.current.relative_humidity_2m == null
  ) {
    throw new Error('Weather data incomplete');
  }

  const rawTemp = Number(weatherData.current.temperature_2m);
  const rawRh = Number(weatherData.current.relative_humidity_2m);
  if (!Number.isFinite(rawTemp) || !Number.isFinite(rawRh)) {
    throw new Error('Weather data incomplete');
  }

  const rawWind = Number(weatherData.current.wind_speed_10m);
  const rawCloud = weatherData.current.cloud_cover != null ? Number(weatherData.current.cloud_cover) : 50;

  const temp = Math.round(rawTemp);
  const rh = Math.round(rawRh);
  const wind = Number.isFinite(rawWind) ? Math.round(rawWind) : 0;
  const cloud = Number.isFinite(rawCloud) ? Math.round(rawCloud) : 50;
  const isDay =
    weatherData.current.is_day !== undefined ? weatherData.current.is_day === 1 : true;

  let airQualityIndex: number | null = null;
  if (aqiData && aqiData.current && aqiData.current.us_aqi != null) {
    const rawAqi = Number(aqiData.current.us_aqi);
    if (Number.isFinite(rawAqi) && rawAqi >= 0) {
      airQualityIndex = Math.round(rawAqi);
    }
  }

  let forecast: ForecastHourly | null = null;
  if (weatherData.hourly && Array.isArray(weatherData.hourly.time)) {
    forecast = {
      time: weatherData.hourly.time,
      temperature_2m: Array.isArray(weatherData.hourly.temperature_2m) ? weatherData.hourly.temperature_2m : [],
      relative_humidity_2m: Array.isArray(weatherData.hourly.relative_humidity_2m) ? weatherData.hourly.relative_humidity_2m : [],
      wind_speed_10m: Array.isArray(weatherData.hourly.wind_speed_10m) ? weatherData.hourly.wind_speed_10m : [],
      cloud_cover: Array.isArray(weatherData.hourly.cloud_cover) ? weatherData.hourly.cloud_cover : [],
      is_day: Array.isArray(weatherData.hourly.is_day) ? weatherData.hourly.is_day : [],
      us_aqi: Array.isArray(aqiData?.hourly?.us_aqi) ? aqiData.hourly.us_aqi : []
    };
  }

  const currentHour = parseLocalHourFromIso(weatherData.current.time);

  return {
    temperatureC: Math.max(0, Math.min(50, temp)),
    relativeHumidity: Math.max(10, Math.min(100, rh)),
    windSpeedKmh: Math.max(0, Math.min(60, wind)),
    cloudCover: Math.max(0, Math.min(100, cloud)),
    isDay,
    airQualityIndex,
    forecast,
    currentHour,
    syncedAt: Date.now()
  };
}

export async function fetchWeatherForCoords(
  lat: number,
  lon: number,
  signal?: AbortSignal
): Promise<SyncedWeatherData> {
  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover,is_day` +
    `&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover,is_day` +
    `&timezone=auto&forecast_days=1`;

  const aqiUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    `&current=us_aqi&hourly=us_aqi&timezone=auto&forecast_days=1`;

  const [weatherRes, aqiRes] = await Promise.all([
    fetchWithTimeout(forecastUrl, signal),
    fetchWithTimeout(aqiUrl, signal).catch(() => null)
  ]);

  if (weatherRes.status === 429) {
    throw new Error('Rate limit reached — please wait a moment and retry');
  }
  if (!weatherRes.ok) {
    throw new Error(`Weather API error (${weatherRes.status})`);
  }

  const weatherData = await weatherRes.json();
  let aqiData: any = null;
  if (aqiRes && aqiRes.ok) {
    try {
      aqiData = await aqiRes.json();
    } catch {
      aqiData = null;
    }
  }

  return parseWeatherPayload(weatherData, aqiData);
}
