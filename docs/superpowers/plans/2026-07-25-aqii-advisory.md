# AQI Advisory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add US AQI as a display-only advisory metric in the Config tab's ambient indicators panel

**Architecture:** Extend existing weather sync to fetch AQI in parallel from Open-Meteo Air Quality API. Store in state, persist to localStorage, display in a 3-column grid alongside Dew Point and ELS.

**Tech Stack:** Vanilla JavaScript, Open-Meteo Air Quality API, Tailwind CSS

## Global Constraints

- AQI is advisory only — no changes to ELS calculation or training recommendations
- US AQI scale (0-500) only
- Auto-fetch with weather sync (search or GPS)
- Never block weather sync on AQI failure
- Follow existing code patterns in index.html

---

## File Structure

| File | Responsibility |
|------|----------------|
| `index.html` | All changes: state, UI, fetch logic, display function |

---

### Task 1: Add AQI to State and Persistence

**Files:**
- Modify: `index.html:1145-1160` (state object)
- Modify: `index.html:1163-1179` (saveState function)
- Modify: `index.html:1181-1205` (loadState function)

**Interfaces:**
- Consumes: None (foundational task)
- Produces: `state.airQualityIndex` property available for later tasks

- [ ] **Step 1: Add airQualityIndex to state object**

Find the state object declaration (line 1145) and add `airQualityIndex: null` after `forecast: null`:

```javascript
const state = {
  distanceMeters: 5000,
  hours: 0,
  minutes: 20,
  seconds: 0,
  temperatureC: 15,
  relativeHumidity: 50,
  windSpeedKmh: 0,
  cloudCover: 50,
  splitDistance: 1000,
  viewMode: 'pace',
  activeTab: 'config',
  unit: 'metric',
  heatTolerance: 'medium',
  forecast: null,
  airQualityIndex: null
};
```

- [ ] **Step 2: Add airQualityIndex to saveState()**

Find the `saveState()` function (line 1163) and add `airQualityIndex: state.airQualityIndex` to the localStorage object:

```javascript
function saveState() {
  localStorage.setItem('vdot_pace_state', JSON.stringify({
    distanceMeters: state.distanceMeters,
    hours: state.hours,
    minutes: state.minutes,
    seconds: state.seconds,
    temperatureC: state.temperatureC,
    relativeHumidity: state.relativeHumidity,
    windSpeedKmh: state.windSpeedKmh,
    cloudCover: state.cloudCover,
    viewMode: state.viewMode,
    splitDistance: state.splitDistance,
    activeTab: state.activeTab,
    unit: state.unit,
    heatTolerance: state.heatTolerance,
    airQualityIndex: state.airQualityIndex
  }));
}
```

- [ ] **Step 3: Add airQualityIndex to loadState()**

Find the `loadState()` function (line 1181) and add the restore line after `heatTolerance`:

```javascript
if (data.airQualityIndex !== undefined) state.airQualityIndex = data.airQualityIndex;
```

- [ ] **Step 4: Verify state persistence works**

Run: `npm run dev`
- Open browser, open DevTools Console
- Run: `state.airQualityIndex = 42; saveState();`
- Reload page
- Run: `console.log(state.airQualityIndex)` → should output `42`

- [ ] **Step 5: Commit**

```bash
git add index.html
git commit -m "feat(aqi): add airQualityIndex to state and localStorage persistence"
```

---

### Task 2: Add AQI HTML to Ambient Indicators Panel

**Files:**
- Modify: `index.html:587-599` (ambient indicators panel)

**Interfaces:**
- Consumes: None
- Produces: `#aqi-val` and `#aqi-label` elements for Task 4 to populate

- [ ] **Step 1: Update grid-cols from 2 to 3**

Find the ambient indicators panel (line 588) and change `grid-cols-2` to `grid-cols-3`:

```html
<div class="bg-slate-900/50 border border-slate-800 rounded-lg p-3.5 grid grid-cols-3 gap-3.5 text-xs shadow-inner">
```

- [ ] **Step 2: Add AQI column after Weather Impact Index**

After the Weather Impact Index `</div>` (line 599), add the AQI column:

```html
<div>
  <span class="block text-slate-400 font-bold text-[10px] mb-1.5 uppercase tracking-wider">Air Quality Index</span>
  <span class="font-extrabold font-mono text-white text-base" id="aqi-val">--</span>
  <span class="block text-[10px] font-bold text-slate-500 mt-1" id="aqi-label">AQI unavailable</span>
</div>
```

- [ ] **Step 3: Verify HTML renders correctly**

Run: `npm run dev`
- Open browser, navigate to Config tab
- Verify 3-column grid shows: Dew Point | Weather Impact Index | Air Quality Index
- Verify AQI shows `--` with "AQI unavailable" label

- [ ] **Step 4: Commit**

```bash
git add index.html
git commit -m "feat(aqi): add AQI column to ambient indicators panel"
```

---

### Task 3: Add AQI Color Coding and Display Function

**Files:**
- Modify: `index.html` (add new function near other display helpers)

**Interfaces:**
- Consumes: `state.airQualityIndex` from Task 1
- Produces: `updateAQIDisplay()` function for Task 5 to call

- [ ] **Step 1: Add getAQICategory() helper function**

Add this function after the `loadState()` function (after line 1205):

```javascript
function getAQICategory(aqi) {
  if (aqi === null || aqi === undefined) return { category: 'AQI unavailable', color: 'text-slate-500' };
  if (aqi <= 50) return { category: 'Good', color: 'text-emerald-400' };
  if (aqi <= 100) return { category: 'Moderate', color: 'text-yellow-400' };
  if (aqi <= 150) return { category: 'Unhealthy for Sensitive', color: 'text-orange-400' };
  if (aqi <= 200) return { category: 'Unhealthy', color: 'text-red-400' };
  if (aqi <= 300) return { category: 'Very Unhealthy', color: 'text-purple-400' };
  return { category: 'Hazardous', color: 'text-rose-500' };
}
```

- [ ] **Step 2: Add getAQIHealthNote() helper function**

Add this function immediately after `getAQICategory()`:

```javascript
function getAQIHealthNote(aqi) {
  if (aqi === null || aqi === undefined) return '';
  if (aqi <= 50) return 'Safe for all training';
  if (aqi <= 100) return 'Generally safe';
  if (aqi <= 150) return 'Sensitive groups caution';
  if (aqi <= 200) return 'Reduce intensity';
  if (aqi <= 300) return 'Avoid outdoor training';
  return 'Stay indoors';
}
```

- [ ] **Step 3: Add updateAQIDisplay() function**

Add this function immediately after `getAQIHealthNote()`:

```javascript
function updateAQIDisplay() {
  const aqiVal = document.getElementById('aqi-val');
  const aqiLabel = document.getElementById('aqi-label');
  if (!aqiVal || !aqiLabel) return;

  const aqi = state.airQualityIndex;
  const { category, color } = getAQICategory(aqi);
  const healthNote = getAQIHealthNote(aqi);

  if (aqi !== null && aqi !== undefined) {
    aqiVal.textContent = aqi;
    aqiVal.className = `font-extrabold font-mono text-base ${color}`;
    aqiLabel.textContent = category;
    aqiLabel.className = `block text-[10px] font-bold mt-1 ${color}`;
  } else {
    aqiVal.textContent = '--';
    aqiVal.className = 'font-extrabold font-mono text-white text-base';
    aqiLabel.textContent = 'AQI unavailable';
    aqiLabel.className = 'block text-[10px] font-bold text-slate-500 mt-1';
  }
}
```

- [ ] **Step 4: Verify display function works**

Run: `npm run dev`
- Open browser, open DevTools Console
- Run: `state.airQualityIndex = 42; updateAQIDisplay();`
- Verify AQI shows `42` in green with "Good" label
- Run: `state.airQualityIndex = 180; updateAQIDisplay();`
- Verify AQI shows `180` in red with "Unhealthy" label
- Run: `state.airQualityIndex = null; updateAQIDisplay();`
- Verify AQI shows `--` with "AQI unavailable"

- [ ] **Step 5: Commit**

```bash
git add index.html
git commit -m "feat(aqi): add AQI color coding and display function"
```

---

### Task 4: Fetch AQI with Weather Search

**Files:**
- Modify: `index.html:2401-2472` (performWeatherSearch function)

**Interfaces:**
- Consumes: `state.airQualityIndex` from Task 1, `updateAQIDisplay()` from Task 3
- Produces: AQI data populated after weather sync

- [ ] **Step 1: Add AQI fetch to performWeatherSearch()**

Find the `performWeatherSearch()` function (line 2401). After the weather API fetch succeeds and before the `recalculate()` call, add the AQI fetch:

The modified function should look like this (showing the relevant section starting from the weather fetch):

```javascript
async function performWeatherSearch() {
  const input = document.getElementById('weather-location-input');
  const status = document.getElementById('weather-status');
  const query = input.value.trim();
  if (!query) return;

  status.textContent = "Searching...";
  status.className = "text-[10px] font-mono font-bold text-amber-500 uppercase tracking-wide";

  try {
    const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1`);
    const geoData = await geoRes.json();

    if (!geoData.results || geoData.results.length === 0) {
      status.textContent = "City not found";
      status.className = "text-[10px] font-mono font-bold text-rose-500 uppercase tracking-wide";
      return;
    }

    const city = geoData.results[0];
    const lat = city.latitude;
    const lon = city.longitude;
    const cityName = city.name + (city.admin1 ? `, ${city.admin1}` : '') + (city.country_code ? ` [${city.country_code.toUpperCase()}]` : '');

    status.textContent = "Fetching...";
    status.className = "text-[10px] font-mono font-bold text-amber-500 uppercase tracking-wide";

    const [weatherRes, aqiRes] = await Promise.all([
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover&forecast_days=1`),
      fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi&forecast_days=1`).catch(() => null)
    ]);

    const weatherData = await weatherRes.json();

    if (!weatherData.current) {
      status.textContent = "Weather unavailable";
      status.className = "text-[10px] font-mono font-bold text-rose-500 uppercase tracking-wide";
      return;
    }

    const temp = Math.round(weatherData.current.temperature_2m);
    const rh = Math.round(weatherData.current.relative_humidity_2m);
    const wind = Math.round(weatherData.current.wind_speed_10m || 0);
    const cloud = Math.round(weatherData.current.cloud_cover != null ? weatherData.current.cloud_cover : 50);

    state.temperatureC = Math.max(0, Math.min(50, temp));
    state.relativeHumidity = Math.max(10, Math.min(100, rh));
    state.windSpeedKmh = Math.max(0, Math.min(60, wind));
    state.cloudCover = Math.max(0, Math.min(100, cloud));

    // Fetch AQI
    state.airQualityIndex = null;
    if (aqiRes && aqiRes.ok) {
      try {
        const aqiData = await aqiRes.json();
        if (aqiData.current && aqiData.current.us_aqi !== undefined) {
          state.airQualityIndex = Math.round(aqiData.current.us_aqi);
        }
      } catch (e) {
        console.error('AQI parse error', e);
      }
    }
    updateAQIDisplay();

    // Store hourly forecast for timeline
    if (weatherData.hourly) {
      state.forecast = weatherData.hourly;
    }

    document.getElementById('temp-slider').value = state.temperatureC;
    document.getElementById('humidity-slider').value = state.relativeHumidity;
    document.getElementById('wind-slider').value = state.windSpeedKmh;
    document.getElementById('cloud-slider').value = state.cloudCover;

    updateTempSliderDisplay(state.temperatureC);
    updateHumiditySliderDisplay(state.relativeHumidity);
    document.getElementById('wind-display').textContent = `${state.windSpeedKmh} km/h`;
    document.getElementById('cloud-display').textContent = `${state.cloudCover}%`;
    updateWeatherPresetsUI(state.temperatureC, state.relativeHumidity);

    status.textContent = `${cityName} synced!`;
    status.className = "text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-wide";

    recalculate();
  } catch (error) {
    console.error(error);
    status.textContent = "Sync error";
    status.className = "text-[10px] font-mono font-bold text-rose-500 uppercase tracking-wide";
  }
}
```

- [ ] **Step 2: Verify AQI fetches with weather search**

Run: `npm run dev`
- Open browser, open DevTools Console
- Search for "London" in the weather search box
- Verify AQI badge updates with a value and color
- Verify weather data still loads correctly

- [ ] **Step 3: Verify error handling**

Run: `npm run dev`
- Open browser, open DevTools Console
- Search for a city
- Verify if AQI API fails, weather still syncs and AQI shows "unavailable"

- [ ] **Step 4: Commit**

```bash
git add index.html
git commit -m "feat(aqi): fetch AQI in parallel with weather search"
```

---

### Task 5: Fetch AQI with GPS Sync

**Files:**
- Modify: `index.html:2481-2550` (GPS click handler)

**Interfaces:**
- Consumes: `state.airQualityIndex` from Task 1, `updateAQIDisplay()` from Task 3
- Produces: AQI data populated after GPS weather sync

- [ ] **Step 1: Add AQI fetch to GPS handler**

Find the GPS click handler (line 2481). Modify the weather fetch inside `navigator.geolocation.getCurrentPosition` to fetch AQI in parallel:

The modified GPS handler should look like this:

```javascript
document.getElementById('weather-gps-btn').addEventListener('click', () => {
  const status = document.getElementById('weather-status');
  if (!navigator.geolocation) {
    status.textContent = "No GPS support";
    status.className = "text-[10px] font-mono font-bold text-rose-500 uppercase tracking-wide";
    return;
  }

  status.textContent = "GPS locating...";
  status.className = "text-[10px] font-mono font-bold text-amber-500 uppercase tracking-wide";

  navigator.geolocation.getCurrentPosition(async (position) => {
    const lat = position.coords.latitude;
    const lon = position.coords.longitude;

    status.textContent = "Syncing GPS...";
    status.className = "text-[10px] font-mono font-bold text-amber-500 uppercase tracking-wide";

    try {
      const [weatherRes, aqiRes] = await Promise.all([
        fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,cloud_cover&forecast_days=1`),
        fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi&forecast_days=1`).catch(() => null)
      ]);

      const weatherData = await weatherRes.json();

      if (!weatherData.current) {
        status.textContent = "No data";
        status.className = "text-[10px] font-mono font-bold text-rose-500 uppercase tracking-wide";
        return;
      }

      const temp = Math.round(weatherData.current.temperature_2m);
      const rh = Math.round(weatherData.current.relative_humidity_2m);
      const wind = Math.round(weatherData.current.wind_speed_10m || 0);
      const cloud = Math.round(weatherData.current.cloud_cover != null ? weatherData.current.cloud_cover : 50);

      state.temperatureC = Math.max(0, Math.min(50, temp));
      state.relativeHumidity = Math.max(10, Math.min(100, rh));
      state.windSpeedKmh = Math.max(0, Math.min(60, wind));
      state.cloudCover = Math.max(0, Math.min(100, cloud));

      // Fetch AQI
      state.airQualityIndex = null;
      if (aqiRes && aqiRes.ok) {
        try {
          const aqiData = await aqiRes.json();
          if (aqiData.current && aqiData.current.us_aqi !== undefined) {
            state.airQualityIndex = Math.round(aqiData.current.us_aqi);
          }
        } catch (e) {
          console.error('AQI parse error', e);
        }
      }
      updateAQIDisplay();

      // Store hourly forecast for timeline
      if (weatherData.hourly) {
        state.forecast = weatherData.hourly;
      }

      document.getElementById('temp-slider').value = state.temperatureC;
      document.getElementById('humidity-slider').value = state.relativeHumidity;
      document.getElementById('wind-slider').value = state.windSpeedKmh;
      document.getElementById('cloud-slider').value = state.cloudCover;

      updateTempSliderDisplay(state.temperatureC);
      updateHumiditySliderDisplay(state.relativeHumidity);
      document.getElementById('wind-display').textContent = `${state.windSpeedKmh} km/h`;
      document.getElementById('cloud-display').textContent = `${state.cloudCover}%`;
      updateWeatherPresetsUI(state.temperatureC, state.relativeHumidity);

      status.textContent = "Local GPS synced!";
      status.className = "text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-wide";

      recalculate();
    } catch (e) {
      console.error(e);
      status.textContent = "Sync error";
      status.className = "text-[10px] font-mono font-bold text-rose-500 uppercase tracking-wide";
    }
  }, (error) => {
    let errorText = "GPS unavailable";
    if (error.code === 1) { // PERMISSION_DENIED
      errorText = "GPS denied";
    } else if (error.code === 2) { // POSITION_UNAVAILABLE
      errorText = "GPS unavailable";
    } else if (error.code === 3) { // TIMEOUT
      errorText = "GPS timeout";
    }
    status.textContent = errorText;
    status.className = "text-[10px] font-mono font-bold text-rose-500 uppercase tracking-wide";
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
});
```

- [ ] **Step 2: Verify AQI fetches with GPS sync**

Run: `npm run dev`
- Open browser, open DevTools Console
- Click GPS button
- Verify AQI badge updates with a value and color
- Verify weather data still loads correctly

- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "feat(aqi): fetch AQI in parallel with GPS weather sync"
```

---

### Task 6: Final Integration Test

**Files:**
- None (verification only)

**Interfaces:**
- Consumes: All previous tasks
- Produces: Verified working feature

- [ ] **Step 1: Test weather search with AQI**

Run: `npm run dev`
- Search for "Beijing" (known for poor air quality)
- Verify AQI shows a high value with orange/red/purple color
- Search for "Reykjavik" (known for clean air)
- Verify AQI shows a low value with green color

- [ ] **Step 2: Test GPS sync with AQI**

Run: `npm run dev`
- Click GPS button
- Verify AQI updates
- Verify color coding matches the AQI value

- [ ] **Step 3: Test error handling**

Run: `npm run dev`
- Open DevTools Network tab
- Set to "Offline"
- Try to search for a city
- Verify weather shows error, AQI shows "unavailable"

- [ ] **Step 4: Test localStorage persistence**

Run: `npm run dev`
- Search for a city
- Reload page
- Verify AQI value persists from localStorage

- [ ] **Step 5: Test responsive layout**

Run: `npm run dev`
- Open DevTools, toggle device toolbar
- Test on iPhone SE (375px) → verify AQI stacks below Dew Point and ELS
- Test on Desktop (1280px) → verify 3-column layout

- [ ] **Step 6: Run existing tests**

Run: `npm run test`
- Verify all existing ELS and Decision Engine tests still pass

- [ ] **Step 7: Final commit**

```bash
git add -A
git commit -m "feat(aqi): complete AQI advisory feature"
```
