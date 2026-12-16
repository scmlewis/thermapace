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

  const res = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=5`,
    { signal }
  );
  if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
  const data = await res.json();
  if (!Array.isArray(data.results)) return [];

  return data.results.map((c: any) => ({
    name: c.name,
    admin1: c.admin1,
    country_code: c.country_code,
    latitude: c.latitude,
    longitude: c.longitude,
    displayName: formatCityDisplayName(c)
  }));
}

export function parseWeatherPayload(weatherData: any, aqiData: any | null): SyncedWeatherData {
  if (!weatherData || !weatherData.current) {
    throw new Error('Weather data unavailable');
  }

  const temp = Math.round(weatherData.current.temperature_2m);
  const rh = Math.round(weatherData.current.relative_humidity_2m);
  const wind = Math.round(weatherData.current.wind_speed_10m || 0);
  const cloud = Math.round(
    weatherData.current.cloud_cover != null ? weatherData.current.cloud_cover : 50
  );
  const isDay =
    weatherData.current.is_day !== undefined ? weatherData.current.is_day === 1 : true;

  let airQualityIndex: number | null = null;
  if (aqiData && aqiData.current && aqiData.current.us_aqi != null) {
    airQualityIndex = Math.round(aqiData.current.us_aqi);
  }

  let forecast: ForecastHourly | null = null;
  if (weatherData.hourly && Array.isArray(weatherData.hourly.time)) {
    forecast = {
      time: weatherData.hourly.time,
      temperature_2m: weatherData.hourly.temperature_2m || [],
      relative_humidity_2m: weatherData.hourly.relative_humidity_2m || [],
      wind_speed_10m: weatherData.hourly.wind_speed_10m || [],
      cloud_cover: weatherData.hourly.cloud_cover || [],
      is_day: weatherData.hourly.is_day || [],
      us_aqi: aqiData?.hourly?.us_aqi || []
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
    fetch(forecastUrl, { signal }),
    fetch(aqiUrl, { signal }).catch(() => null)
  ]);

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
