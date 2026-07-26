# AQI Advisory Feature Design

**Date:** 2026-07-25  
**Status:** Approved  
**Scope:** Add US AQI (Air Quality Index) as a display-only advisory metric in the Config tab

---

## Overview

Add Air Quality Index (AQI) data to ThermaPace as a separate advisory metric alongside the existing weather metrics. AQI provides runners with air quality context independent of the heat-stress-focused Environmental Load Score (ELS).

## Requirements

| Requirement | Decision |
|-------------|----------|
| AQI integration | Separate advisory metric (not integrated into ELS) |
| AQI standard | US AQI only (0-500 scale) |
| UI location | Config tab, within "Calculated Ambient Indicators" panel |
| Training impact | Display only — no changes to training recommendations |
| Fetch behavior | Auto-fetch with weather sync (search or GPS) |

## Data Flow

### API Integration

**Endpoint:** `https://air-quality-api.open-meteo.com/v1/air-quality`

**Request:**
```
GET /v1/air-quality?latitude={lat}&longitude={lon}&current=us_aqi&forecast_days=1
```

**Response:**
```json
{
  "current": {
    "us_aqi": 42
  }
}
```

### Fetch Pattern

1. User triggers weather sync (search or GPS)
2. Weather API and AQI API are fetched **in parallel**
3. Weather data updates sliders and ELS calculation
4. AQI data updates the ambient indicators panel
5. Both stored in `state` and persisted to localStorage

### Why Parallel Fetch

Weather and AQI are independent API calls. Fetching in parallel adds ~0ms latency (both complete within the slower API's response time). Sequential fetching would double sync time.

## State Management

### State Addition

```javascript
state.airQualityIndex = null;  // US AQI value (0-500) or null if unavailable
```

### Persistence

- Save `airQualityIndex` to localStorage alongside other weather state
- Restore on page load
- Clear when weather data is reset

### Error Handling

| Scenario | Behavior |
|----------|----------|
| AQI fetch fails | Show `--` with `AQI unavailable` label |
| AQI returns null/undefined | Treat as unavailable |
| Weather sync fails | AQI not fetched (weather is primary) |
| Network offline | Show `--` with `AQI unavailable` label |

**Key principle:** Never block weather sync on AQI failure. Weather data is primary; AQI is supplementary.

## UI Changes

### Current State (lines 587-599)

The "Calculated Ambient Indicators" panel currently uses a 2-column grid:

```html
<div class="bg-slate-900/50 border border-slate-800 rounded-lg p-3.5 grid grid-cols-2 gap-3.5 text-xs shadow-inner">
  <div>Dew Point</div>
  <div>Weather Impact Index</div>
</div>
```

### Proposed State

Convert to 3-column grid with AQI:

```html
<div class="bg-slate-900/50 border border-slate-800 rounded-lg p-3.5 grid grid-cols-3 gap-3.5 text-xs shadow-inner">
  <div>Dew Point</div>
  <div>Weather Impact Index</div>
  <div>Air Quality Index</div>
</div>
```

### AQI Display Structure

```html
<div>
  <span class="block text-slate-400 font-bold text-[10px] mb-1.5 uppercase tracking-wider">Air Quality Index</span>
  <span class="font-extrabold font-mono text-white text-base" id="aqi-val">--</span>
  <span class="block text-[10px] font-bold mt-1" id="aqi-label">AQI unavailable</span>
</div>
```

### Color Coding (US AQI Standards)

| AQI Range | Category | Color | Health Note |
|-----------|----------|-------|-------------|
| 0–50 | Good | Emerald (green) | Safe for all training |
| 51–100 | Moderate | Yellow | Generally safe |
| 101–150 | Unhealthy for Sensitive | Orange | Sensitive groups caution |
| 151–200 | Unhealthy | Red | Reduce intensity |
| 201–300 | Very Unhealthy | Purple | Avoid outdoor training |
| 301–500 | Hazardous | Maroon | Stay indoors |

### Responsive Behavior

- Desktop (≥640px): 3-column grid (Dew Point | ELS | AQI)
- Mobile (<640px): Single column stack (Dew Point, ELS, AQI stacked vertically)

## Files to Modify

| File | Changes |
|------|---------|
| `index.html` | Add AQI HTML in ambient indicators panel; update grid-cols; add AQI state; modify `performWeatherSearch()` and GPS handler to fetch AQI; add `updateAQIDisplay()` function |
| `src/engine.js` | No changes (AQI is advisory only, not part of ELS calculation) |
| `tests/els.test.js` | No changes (AQI not part of ELS) |

## Testing

### Manual Testing

1. Search for a city → verify AQI badge appears with value and color
2. Use GPS sync → verify AQI updates
3. Test with city known for poor air quality → verify color changes
4. Disconnect network → verify graceful "AQI unavailable" display
5. Verify AQI persists in localStorage on reload

### Edge Cases

- AQI API returns null → show "unavailable"
- AQI API is slower than weather → show "--" until loaded
- User is offline → show "unavailable"
- City has no AQI data → show "unavailable"

## Success Criteria

- [ ] AQI value displays in Config tab ambient indicators panel
- [ ] Color coding matches US AQI standards
- [ ] AQI fetches automatically with weather sync
- [ ] Graceful error handling when AQI unavailable
- [ ] No impact on ELS calculation or training recommendations
- [ ] Responsive layout works on mobile and desktop
