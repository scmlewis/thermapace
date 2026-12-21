// Main application controller for ThermaPace VDOT (v3 modular TypeScript architecture).
import {
  type ComputedZone,
  type ForecastHourSummary,
  type HeatTolerance,
  type TrainingTypeId,
  type UnitSystem,
  type ViewMode
} from './engine.js';
import {
  formatPaceNoUnit,
  formatTemperatureDual,
  formatWindSpeed
} from './format.js';
import { renderIcons } from './icons.js';
import {
  addRecentCity,
  applyQueryToState,
  createInitialState,
  createScenarioSnapshot,
  DEFAULTS,
  encodeStateToQuery,
  loadStateFromStorage,
  MAX_SCENARIOS,
  saveStateToStorage,
  type AppState,
  type TabId
} from './state.js';
import { renderPaceShiftChart } from './ui/chart.js';
import { showToast, toggleCollapsible, trapFocusInModal } from './ui/components.js';
import { renderAll, updateDistanceHelper, updateSliderDisplays } from './ui/render.js';
import {
  fetchWeatherForCoords,
  searchCities,
  type GeocodingCity,
  type SyncedWeatherData
} from './weather.js';

export function initApp(): { state: AppState; recalculate: () => void; switchTab: (tab: TabId) => void } {
  renderIcons();

  const state = createInitialState();
  let lastComputedZones: ComputedZone[] | null = null;
  let lastRetryAction: (() => void) | null = null;
  let weatherAbortController: AbortController | null = null;
  let autocompleteController: AbortController | null = null;
  let autocompleteResults: GeocodingCity[] = [];
  let autocompleteActiveIndex = -1;

  // --- Persistence (debounced) ---
  let saveTimeout: ReturnType<typeof setTimeout> | null = null;
  let saveDirty = false;

  function scheduleSaveState(): void {
    saveDirty = true;
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
      saveDirty = false;
      saveStateToStorage(state);
    }, 300);
  }

  window.addEventListener('pagehide', () => {
    if (saveDirty) {
      if (saveTimeout) clearTimeout(saveTimeout);
      saveStateToStorage(state);
    }
  });

  // --- Recalculate ---
  let recalcScheduled = false;
  function scheduleRecalculate(): void {
    if (recalcScheduled) return;
    recalcScheduled = true;
    requestAnimationFrame(() => {
      recalcScheduled = false;
      recalculate();
    });
  }

  function syncSlidersFromState(): void {
    const setVal = (id: string, val: number | string) => {
      const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
      if (el) el.value = String(val);
    };
    setVal('custom-distance', Math.round(state.distanceMeters));
    setVal('time-hours', state.hours);
    setVal('time-minutes', state.minutes);
    setVal('time-seconds', state.seconds);
    setVal('temp-slider', state.temperatureC);
    setVal('humidity-slider', state.relativeHumidity);
    setVal('wind-slider', state.windSpeedKmh);
    setVal('cloud-slider', state.cloudCover);
    setVal('split-distance-select', state.splitDistance);
    updateSliderDisplays(state);
    updateDistanceHelper(state.distanceMeters, state.unit);
    updateDistancePresetsUI(state.distanceMeters);
    updateWeatherPresetsUI(state.temperatureC, state.relativeHumidity);
    updateHeatToleranceUI(state.heatTolerance);
    updateViewModeUI(state.viewMode);
    updateUnitTogglesUI(state.unit);
  }

  function recalculate(persist: boolean = true): void {
    const res = renderAll(state, {
      onSelectWorkout: (workout: TrainingTypeId) => {
        state.selectedWorkout = workout;
        saveStateToStorage(state);
        recalculate();
      },
      onPreviewForecastHour: (summary: ForecastHourSummary) => {
        if (state.previewHourIndex === null) {
          state.liveSnapshot = {
            temperatureC: state.temperatureC,
            relativeHumidity: state.relativeHumidity,
            windSpeedKmh: state.windSpeedKmh,
            cloudCover: state.cloudCover,
            isDay: state.isDay,
            airQualityIndex: state.airQualityIndex
          };
        }
        state.previewHourIndex = summary.index;
        state.temperatureC = summary.tempC;
        state.relativeHumidity = summary.rh;
        state.windSpeedKmh = summary.windKmh;
        state.cloudCover = summary.cloudCover;
        state.isDay = summary.isDay;
        if (summary.aqi !== null) state.airQualityIndex = summary.aqi;
        syncSlidersFromState();
        recalculate();
      },
      onRemoveScenario: (id: string) => {
        state.scenarios = state.scenarios.filter(s => s.id !== id);
        saveStateToStorage(state);
        recalculate();
      }
    });
    lastComputedZones = res.zones;
    if (persist) scheduleSaveState();
  }

  function exitForecastPreview(): void {
    if (state.previewHourIndex === null) return;
    if (state.liveSnapshot) {
      state.temperatureC = state.liveSnapshot.temperatureC;
      state.relativeHumidity = state.liveSnapshot.relativeHumidity;
      state.windSpeedKmh = state.liveSnapshot.windSpeedKmh;
      state.cloudCover = state.liveSnapshot.cloudCover;
      state.isDay = state.liveSnapshot.isDay;
      state.airQualityIndex = state.liveSnapshot.airQualityIndex;
    }
    state.previewHourIndex = null;
    state.liveSnapshot = null;
    syncSlidersFromState();
    recalculate();
  }

  // --- UI Toggle Synchronizers ---
  function updateDistancePresetsUI(activeMeters: number): void {
    document.querySelectorAll<HTMLButtonElement>('#distance-presets button').forEach(btn => {
      const meters = parseFloat(btn.getAttribute('data-meters') || '0');
      const isActive = Math.abs(meters - activeMeters) < 1.0;
      btn.setAttribute('aria-pressed', String(isActive));
      btn.className = isActive
        ? 'btn-press px-2 py-2 text-center font-athletic text-sm font-bold tracking-wide rounded-lg bg-brand-accent text-[#0C0D0F] border-none cursor-pointer'
        : 'btn-press px-2 py-2 text-center font-athletic text-sm font-semibold tracking-wide rounded-lg bg-[#1A1D22] hover:bg-[#23272F] text-zinc-200 border border-white/[0.08] cursor-pointer';
    });
  }

  function updateWeatherPresetsUI(activeTemp: number, activeRh: number): void {
    document.querySelectorAll<HTMLButtonElement>('#weather-presets button').forEach(btn => {
      const temp = parseInt(btn.getAttribute('data-temp') || '0', 10);
      const rh = parseInt(btn.getAttribute('data-rh') || '0', 10);
      const isActive = temp === activeTemp && rh === activeRh;
      btn.setAttribute('aria-pressed', String(isActive));
      btn.className = isActive
        ? 'btn-press px-3 py-2 text-left text-xs font-semibold rounded-lg bg-brand-accent/12 border border-brand-accent/50 text-brand-accent transition flex items-center justify-between cursor-pointer'
        : 'btn-press px-3 py-2 text-left text-xs font-medium rounded-lg bg-[#161920] border border-white/[0.08] text-zinc-200 hover:border-white/[0.18] transition flex items-center justify-between cursor-pointer';
    });
  }

  function updateHeatToleranceUI(tol: HeatTolerance): void {
    const tolGroup = document.getElementById('heat-tolerance-group');
    if (!tolGroup) return;
    tolGroup.querySelectorAll<HTMLButtonElement>('button').forEach(b => {
      const isActive = b.getAttribute('data-tol') === tol;
      b.setAttribute('aria-pressed', String(isActive));
      b.className = isActive
        ? 'btn-press min-h-[44px] sm:min-h-[34px] px-3.5 py-1 text-xs font-semibold rounded-md bg-white/[0.12] text-white cursor-pointer border-none'
        : 'btn-press min-h-[44px] sm:min-h-[34px] px-3.5 py-1 text-xs font-medium rounded-md text-zinc-400 hover:text-zinc-200 cursor-pointer border-none bg-transparent';
    });
  }

  function updateViewModeUI(mode: ViewMode): void {
    const toggle = document.getElementById('view-mode-toggle');
    if (!toggle) return;
    toggle.querySelectorAll<HTMLButtonElement>('button').forEach(btn => {
      const isActive = btn.getAttribute('data-mode') === mode;
      btn.setAttribute('aria-pressed', String(isActive));
      btn.className = isActive
        ? 'btn-press px-2.5 py-1 text-xs font-semibold rounded-md bg-white/[0.12] text-white cursor-pointer border-none'
        : 'btn-press px-2.5 py-1 text-xs font-medium rounded-md text-zinc-400 hover:text-zinc-200 cursor-pointer border-none bg-transparent';
    });
  }

  function updateUnitTogglesUI(unit: UnitSystem): void {
    document.querySelectorAll<HTMLElement>('[data-unit-toggle]').forEach(group => {
      group.querySelectorAll<HTMLButtonElement>('button').forEach(btn => {
        const isActive = btn.getAttribute('data-unit') === unit;
        btn.setAttribute('aria-pressed', String(isActive));
        btn.className = isActive
          ? 'btn-press px-2.5 py-1 text-xs font-semibold rounded-md bg-white/[0.12] text-white cursor-pointer border-none'
          : 'btn-press px-2.5 py-1 text-xs font-medium rounded-md text-zinc-400 hover:text-zinc-200 cursor-pointer border-none bg-transparent';
      });
    });
  }

  function setUnit(unit: UnitSystem): void {
    if (state.unit === unit) return;
    state.unit = unit;
    updateUnitTogglesUI(unit);
    saveStateToStorage(state);
    recalculate();
  }

  // --- About Modal (with focus trap) ---
  const aboutBtn = document.getElementById('about-btn');
  const aboutModal = document.getElementById('about-modal');
  const aboutModalClose = document.getElementById('about-modal-close');
  const aboutModalBackdrop = document.getElementById('about-modal-backdrop');
  let releaseFocusTrap: (() => void) | null = null;

  function openAboutModal(): void {
    if (!aboutModal) return;
    aboutModal.classList.remove('hidden');
    document.body.classList.add('overflow-hidden');
    renderIcons(aboutModal);
    aboutModalClose?.focus();
    releaseFocusTrap = trapFocusInModal(aboutModal, closeAboutModal);
  }

  function closeAboutModal(): void {
    if (!aboutModal) return;
    aboutModal.classList.add('hidden');
    document.body.classList.remove('overflow-hidden');
    if (releaseFocusTrap) {
      releaseFocusTrap();
      releaseFocusTrap = null;
    }
    aboutBtn?.focus();
  }

  aboutBtn?.addEventListener('click', openAboutModal);
  aboutModalClose?.addEventListener('click', closeAboutModal);
  aboutModalBackdrop?.addEventListener('click', closeAboutModal);

  // --- Reset with Undo ---
  function resetAllInputs(): void {
    const previousSnapshot = { ...state };
    Object.assign(state, {
      ...DEFAULTS,
      activeTab: state.activeTab,
      forecast: null,
      forecastCurrentHour: null,
      previewHourIndex: null,
      liveSnapshot: null,
      airQualityIndex: null,
      locationName: null,
      scenarios: state.scenarios,
      recentCities: state.recentCities
    });
    syncSlidersFromState();
    setWeatherStatus('No location set', 'slate', false);
    recalculate();

    showToast('Inputs reset to defaults.', {
      actionLabel: 'Undo',
      onAction: () => {
        Object.assign(state, previousSnapshot);
        syncSlidersFromState();
        recalculate();
      },
      durationMs: 6000
    });
  }

  document.getElementById('reset-all-btn')?.addEventListener('click', () => {
    const icon = document.querySelector('#reset-all-btn svg, #reset-all-btn i');
    if (icon) {
      icon.classList.remove('reset-spin');
      void (icon as HTMLElement).offsetWidth;
      icon.classList.add('reset-spin');
    }
    resetAllInputs();
  });

  // --- Weather Sync Status & Retry ---
  function setWeatherStatus(
    text: string,
    tone: 'slate' | 'amber' | 'emerald' | 'rose',
    showRetry: boolean
  ): void {
    const status = document.getElementById('weather-status');
    const retryBtn = document.getElementById('weather-retry-btn');
    const toneClass = {
      slate: 'text-slate-400',
      amber: 'text-amber-400',
      emerald: 'text-emerald-400',
      rose: 'text-rose-400'
    }[tone];
    if (status) {
      status.textContent = text;
      status.className = `text-xs font-mono font-bold ${toneClass} uppercase tracking-wide truncate max-w-[200px] sm:max-w-[260px]`;
    }
    if (retryBtn) {
      retryBtn.classList.toggle('hidden', !showRetry);
    }
  }

  document.getElementById('weather-retry-btn')?.addEventListener('click', () => {
    if (lastRetryAction) lastRetryAction();
  });

  function applySyncedWeather(data: SyncedWeatherData, label: string): void {
    state.temperatureC = data.temperatureC;
    state.relativeHumidity = data.relativeHumidity;
    state.windSpeedKmh = data.windSpeedKmh;
    state.cloudCover = data.cloudCover;
    state.isDay = data.isDay;
    state.airQualityIndex = data.airQualityIndex;
    state.forecast = data.forecast;
    state.forecastCurrentHour = data.currentHour;
    state.previewHourIndex = null;
    state.liveSnapshot = null;
    state.locationName = label;
    state.lastSyncedAt = data.syncedAt;

    syncSlidersFromState();
    setWeatherStatus(`${label} synced`, 'emerald', false);
    recalculate();
  }

  function renderRecentCities(): void {
    const container = document.getElementById('recent-cities-bar');
    if (!container) return;
    if (state.recentCities.length === 0) {
      container.classList.add('hidden');
      container.innerHTML = '';
      return;
    }
    container.classList.remove('hidden');
    container.innerHTML = '';
    state.recentCities.forEach((c, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-recent-idx', String(i));
      btn.className =
        'px-2 py-1 text-[11px] font-semibold rounded-md bg-slate-900 border border-slate-800 text-slate-300 hover:border-brand-accent/50 hover:text-white transition cursor-pointer truncate max-w-[140px]';
      btn.textContent = c.name.split(',')[0];
      btn.addEventListener('click', () => {
        void syncCoords(c.lat, c.lon, c.name);
      });
      container.appendChild(btn);
    });
  }

  async function syncCoords(lat: number, lon: number, label: string): Promise<void> {
    if (weatherAbortController) weatherAbortController.abort();
    weatherAbortController = new AbortController();
    lastRetryAction = () => void syncCoords(lat, lon, label);

    setWeatherStatus('Fetching...', 'amber', false);
    try {
      const data = await fetchWeatherForCoords(lat, lon, weatherAbortController.signal);
      applySyncedWeather(data, label);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setWeatherStatus('Sync timed out', 'rose', true);
        return;
      }
      console.error(err);
      const msg = typeof err?.message === 'string' && err.message.includes('Rate limit')
        ? 'Rate limited'
        : 'Sync error';
      setWeatherStatus(msg, 'rose', true);
    }
  }

  // --- City Autocomplete & Search ---
  const locationInput = document.getElementById('weather-location-input') as HTMLInputElement | null;
  const autocompleteMenu = document.getElementById('weather-autocomplete');

  function closeAutocomplete(): void {
    if (autocompleteMenu) {
      autocompleteMenu.classList.add('hidden');
      autocompleteMenu.innerHTML = '';
    }
    autocompleteResults = [];
    autocompleteActiveIndex = -1;
  }

  function selectGeocodingCity(city: GeocodingCity): void {
    if (locationInput) locationInput.value = city.displayName;
    closeAutocomplete();
    addRecentCity(state, { name: city.displayName, lat: city.latitude, lon: city.longitude });
    renderRecentCities();
    void syncCoords(city.latitude, city.longitude, city.displayName);
  }

  function renderAutocomplete(cities: GeocodingCity[]): void {
    if (!autocompleteMenu) return;
    autocompleteResults = cities;
    autocompleteActiveIndex = -1;
    if (cities.length === 0) {
      closeAutocomplete();
      return;
    }
    autocompleteMenu.classList.remove('hidden');
    autocompleteMenu.innerHTML = '';
    cities.forEach((c, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'option');
      btn.setAttribute('data-ac-idx', String(idx));
      btn.className =
        'w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-slate-800 focus:bg-slate-800 transition cursor-pointer flex items-center justify-between gap-2';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'font-semibold truncate';
      nameSpan.textContent = c.displayName;

      const coordsSpan = document.createElement('span');
      coordsSpan.className = 'text-[10px] font-mono text-slate-500 shrink-0';
      coordsSpan.textContent = `${c.latitude.toFixed(1)}, ${c.longitude.toFixed(1)}`;

      btn.appendChild(nameSpan);
      btn.appendChild(coordsSpan);
      btn.addEventListener('click', () => selectGeocodingCity(c));
      autocompleteMenu.appendChild(btn);
    });
  }

  async function performWeatherSearch(): Promise<void> {
    const query = locationInput?.value.trim() || '';
    if (!query) return;
    closeAutocomplete();
    lastRetryAction = () => void performWeatherSearch();
    setWeatherStatus('Searching...', 'amber', false);

    try {
      const cities = await searchCities(query);
      if (cities.length === 0) {
        setWeatherStatus('City not found', 'rose', false);
        return;
      }
      selectGeocodingCity(cities[0]);
    } catch (err: any) {
      console.error(err);
      const msg = err?.name === 'AbortError'
        ? 'Search timed out'
        : typeof err?.message === 'string' && err.message.includes('Rate limit')
          ? 'Rate limited'
          : 'Sync error';
      setWeatherStatus(msg, 'rose', true);
    }
  }

  let acDebounce: ReturnType<typeof setTimeout> | null = null;
  locationInput?.addEventListener('input', () => {
    const q = locationInput.value.trim();
    if (acDebounce) clearTimeout(acDebounce);
    if (q.length < 2) {
      closeAutocomplete();
      return;
    }
    acDebounce = setTimeout(async () => {
      if (autocompleteController) autocompleteController.abort();
      autocompleteController = new AbortController();
      try {
        const cities = await searchCities(q, autocompleteController.signal);
        renderAutocomplete(cities);
      } catch {
        // Ignore aborted or transient autocomplete errors
      }
    }, 280);
  });

  locationInput?.addEventListener('keydown', e => {
    if (autocompleteResults.length > 0 && autocompleteMenu && !autocompleteMenu.classList.contains('hidden')) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        autocompleteActiveIndex = (autocompleteActiveIndex + 1) % autocompleteResults.length;
        autocompleteMenu.querySelectorAll('button').forEach((b, i) => {
          b.classList.toggle('bg-slate-800', i === autocompleteActiveIndex);
        });
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        autocompleteActiveIndex =
          (autocompleteActiveIndex - 1 + autocompleteResults.length) % autocompleteResults.length;
        autocompleteMenu.querySelectorAll('button').forEach((b, i) => {
          b.classList.toggle('bg-slate-800', i === autocompleteActiveIndex);
        });
        return;
      }
      if (e.key === 'Enter' && autocompleteActiveIndex >= 0) {
        e.preventDefault();
        selectGeocodingCity(autocompleteResults[autocompleteActiveIndex]);
        return;
      }
      if (e.key === 'Escape') {
        closeAutocomplete();
        return;
      }
    }
    if (e.key === 'Enter') {
      void performWeatherSearch();
    }
  });

  document.addEventListener('click', e => {
    if (
      autocompleteMenu &&
      !autocompleteMenu.contains(e.target as Node) &&
      e.target !== locationInput
    ) {
      closeAutocomplete();
    }
  });

  document.getElementById('weather-search-btn')?.addEventListener('click', () => {
    void performWeatherSearch();
  });

  // --- GPS Sync ---
  function triggerGpsSync(): void {
    if (!navigator.geolocation) {
      setWeatherStatus('No GPS support', 'rose', false);
      return;
    }
    lastRetryAction = triggerGpsSync;
    setWeatherStatus('GPS locating...', 'amber', false);

    navigator.geolocation.getCurrentPosition(
      pos => {
        void syncCoords(pos.coords.latitude, pos.coords.longitude, 'Local GPS');
      },
      error => {
        const msg =
          error.code === 1
            ? 'GPS denied'
            : error.code === 3
              ? 'GPS timeout'
              : 'GPS unavailable';
        setWeatherStatus(msg, 'rose', true);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  }
  document.getElementById('weather-gps-btn')?.addEventListener('click', triggerGpsSync);

  // --- Input Event Listeners ---
  document.getElementById('distance-presets')?.addEventListener('click', e => {
    const button = (e.target as HTMLElement).closest('button');
    if (!button) return;
    const meters = parseFloat(button.getAttribute('data-meters') || '5000');
    state.distanceMeters = meters;
    const input = document.getElementById('custom-distance') as HTMLInputElement | null;
    if (input) input.value = String(Math.round(meters));
    updateDistancePresetsUI(meters);
    recalculate();
  });

  document.getElementById('custom-distance')?.addEventListener('input', e => {
    const meters = parseFloat((e.target as HTMLInputElement).value) || 0;
    state.distanceMeters = meters;
    updateDistancePresetsUI(meters);
    scheduleRecalculate();
  });

  ['time-hours', 'time-minutes', 'time-seconds'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', () => {
      state.hours = parseInt((document.getElementById('time-hours') as HTMLInputElement).value, 10) || 0;
      state.minutes = parseInt((document.getElementById('time-minutes') as HTMLInputElement).value, 10) || 0;
      state.seconds = parseInt((document.getElementById('time-seconds') as HTMLInputElement).value, 10) || 0;
      scheduleRecalculate();
    });
  });

  document.getElementById('weather-presets')?.addEventListener('click', e => {
    const button = (e.target as HTMLElement).closest('button');
    if (!button) return;
    state.temperatureC = parseInt(button.getAttribute('data-temp') || '15', 10);
    state.relativeHumidity = parseInt(button.getAttribute('data-rh') || '50', 10);
    state.isDay = true;
    state.previewHourIndex = null;
    syncSlidersFromState();
    recalculate();
  });

  document.getElementById('temp-slider')?.addEventListener('input', e => {
    state.temperatureC = parseInt((e.target as HTMLInputElement).value, 10);
    state.previewHourIndex = null;
    updateWeatherPresetsUI(state.temperatureC, state.relativeHumidity);
    scheduleRecalculate();
  });

  document.getElementById('humidity-slider')?.addEventListener('input', e => {
    state.relativeHumidity = parseInt((e.target as HTMLInputElement).value, 10);
    state.previewHourIndex = null;
    updateWeatherPresetsUI(state.temperatureC, state.relativeHumidity);
    scheduleRecalculate();
  });

  document.getElementById('wind-slider')?.addEventListener('input', e => {
    state.windSpeedKmh = parseInt((e.target as HTMLInputElement).value, 10);
    state.previewHourIndex = null;
    scheduleRecalculate();
  });

  document.getElementById('cloud-slider')?.addEventListener('input', e => {
    state.cloudCover = parseInt((e.target as HTMLInputElement).value, 10);
    state.previewHourIndex = null;
    scheduleRecalculate();
  });

  document.getElementById('heat-tolerance-group')?.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest('button');
    if (!btn) return;
    const tol = btn.getAttribute('data-tol') as HeatTolerance;
    if (!tol) return;
    state.heatTolerance = tol;
    updateHeatToleranceUI(tol);
    saveStateToStorage(state);
    recalculate();
  });

  document.getElementById('split-distance-select')?.addEventListener('change', e => {
    state.splitDistance = parseFloat((e.target as HTMLSelectElement).value);
    recalculate();
  });

  document.getElementById('view-mode-toggle')?.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest('button');
    if (!btn) return;
    const mode = btn.getAttribute('data-mode') as ViewMode;
    if (!mode) return;
    state.viewMode = mode;
    updateViewModeUI(mode);
    saveStateToStorage(state);
    recalculate();
  });

  // Both Header & Pacing unit toggles stay synchronized
  document.querySelectorAll<HTMLElement>('[data-unit-toggle]').forEach(group => {
    group.addEventListener('click', e => {
      const btn = (e.target as HTMLElement).closest('button');
      if (!btn) return;
      const unit = btn.getAttribute('data-unit') as UnitSystem;
      if (unit) setUnit(unit);
    });
  });

  // Forecast preview reset button
  document.getElementById('forecast-preview-reset')?.addEventListener('click', exitForecastPreview);

  // Pin Scenario button
  document.getElementById('pin-scenario-btn')?.addEventListener('click', () => {
    const snapshot = createScenarioSnapshot(state);
    if (state.scenarios.length >= MAX_SCENARIOS) {
      state.scenarios = [...state.scenarios.slice(1), snapshot];
      showToast(`Pinned "${snapshot.label}" (replaced oldest scenario).`);
    } else {
      state.scenarios = [...state.scenarios, snapshot];
      showToast(`Pinned "${snapshot.label}" for comparison.`);
    }
    saveStateToStorage(state);
    recalculate();
  });

  // --- Tabs & Keyboard Navigation ---
  const TABS: TabId[] = ['config', 'paces', 'insights'];

  function switchTab(tabId: TabId, persist: boolean = true): void {
    state.activeTab = tabId;
    if (persist) saveStateToStorage(state);

    TABS.forEach(tab => {
      const contentEl = document.getElementById(`tab-content-${tab}`);
      if (!contentEl) return;
      if (tab === tabId) {
        contentEl.classList.remove('hidden');
        contentEl.classList.remove('tab-animate-in');
        void contentEl.offsetWidth;
        contentEl.classList.add('tab-animate-in');
        if (tab === 'paces' && lastComputedZones) {
          renderPaceShiftChart(lastComputedZones, state.unit);
        }
      } else {
        contentEl.classList.add('hidden');
        contentEl.classList.remove('tab-animate-in');
      }
    });

    if (typeof window.scrollTo === 'function' && window.scrollY > 0) {
      window.scrollTo(0, 0);
    }

    const desktopNav = document.getElementById('desktop-nav');
    if (desktopNav) {
      desktopNav.querySelectorAll<HTMLButtonElement>('button[role="tab"]').forEach(btn => {
        const isActive = btn.getAttribute('data-tab') === tabId;
        btn.setAttribute('aria-selected', String(isActive));
        btn.setAttribute('tabindex', isActive ? '0' : '-1');
        btn.className = isActive
          ? 'btn-press flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-[13px] font-semibold bg-brand-accent text-[#0C0D0F] cursor-pointer border-none'
          : 'btn-press flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-[13px] font-medium text-zinc-400 hover:text-zinc-100 bg-transparent cursor-pointer border-none';
      });
    }

    const mobileNav = document.getElementById('mobile-bottom-nav');
    if (mobileNav) {
      mobileNav.querySelectorAll<HTMLButtonElement>('button[role="tab"]').forEach(btn => {
        const isActive = btn.getAttribute('data-tab') === tabId;
        btn.setAttribute('aria-selected', String(isActive));
        btn.setAttribute('tabindex', isActive ? '0' : '-1');
        btn.className = isActive
          ? 'btn-press flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold text-brand-accent cursor-pointer border-none bg-transparent'
          : 'btn-press flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer border-none bg-transparent';
      });
    }
  }

  ['desktop-nav', 'mobile-bottom-nav'].forEach(navId => {
    const nav = document.getElementById(navId);
    nav?.addEventListener('click', e => {
      const button = (e.target as HTMLElement).closest('button[role="tab"]');
      if (!button) return;
      const tabId = button.getAttribute('data-tab') as TabId;
      if (tabId) switchTab(tabId);
    });

    nav?.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const currentIdx = TABS.indexOf(state.activeTab);
      const nextIdx =
        e.key === 'ArrowRight'
          ? (currentIdx + 1) % TABS.length
          : (currentIdx - 1 + TABS.length) % TABS.length;
      switchTab(TABS[nextIdx]);
      nav.querySelector<HTMLButtonElement>(`button[data-tab="${TABS[nextIdx]}"]`)?.focus();
    });
  });

  // Global keyboard shortcuts (1/2/3 tabs, u toggle unit, / search city)
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (aboutModal && !aboutModal.classList.contains('hidden')) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === '1') switchTab('config');
    else if (e.key === '2') switchTab('paces');
    else if (e.key === '3') switchTab('insights');
    else if (e.key === 'u' || e.key === 'U') {
      setUnit(state.unit === 'metric' ? 'imperial' : 'metric');
      showToast(`Switched to ${state.unit === 'metric' ? 'Metric (km, °C)' : 'Imperial (mi, °F)'}.`, {
        durationMs: 2200
      });
    } else if (e.key === '/') {
      e.preventDefault();
      switchTab('config');
      locationInput?.focus();
    }
  });

  // --- Collapsible Sections ---
  function wireCollapsible(
    toggleSel: string,
    panelSel: string,
    chevronSel: string,
    startCollapsed: boolean
  ): void {
    const toggle = document.querySelector<HTMLElement>(toggleSel);
    const panel = document.querySelector<HTMLElement>(panelSel);
    const chevron = document.querySelector<HTMLElement>(chevronSel);
    if (!toggle || !panel) return;
    if (startCollapsed) {
      panel.classList.add('collapsible-content', 'collapsed', 'hidden');
      panel.style.maxHeight = '0px';
      toggle.setAttribute('aria-expanded', 'false');
    }
    toggle.addEventListener('click', () => {
      const isCollapsed = panel.classList.contains('collapsed');
      toggleCollapsible(panel, chevron, isCollapsed);
      toggle.setAttribute('aria-expanded', String(isCollapsed));
    });
  }

  wireCollapsible('#weather-presets-toggle', '#weather-presets', '#weather-presets-chevron', true);
  wireCollapsible('#advanced-weather-toggle', '#advanced-weather-panel', '#advanced-weather-chevron', true);
  wireCollapsible('.why-toggle', '#why-panel', '.why-chevron', true);
  wireCollapsible('.forecast-toggle', '.forecast-panel', '.forecast-chevron', false);
  wireCollapsible('.splits-toggle', '.splits-panel', '.splits-chevron', true);

  // --- Copy Pacing Card & Shareable Link ---
  document.getElementById('copy-clipboard-btn')?.addEventListener('click', async () => {
    const vdotVal = document.getElementById('vdot-score')?.textContent || '--';
    const level = document.getElementById('runner-level')?.textContent || '';
    const elsVal = document.getElementById('advisory-penalty-pct')?.textContent || '0';
    const elsCat = document.getElementById('advisory-level-label')?.textContent || 'Ideal';
    const multi = document.getElementById('current-multiplier-badge')?.textContent || 'x1.000';
    const paceUnit = state.unit === 'metric' ? '/km' : '/mi';

    let shareText = `=== THERMAPACE VDOT CARD ===\n`;
    shareText += `VDOT: ${vdotVal} (${level})\n`;
    shareText += `Weather: ${formatTemperatureDual(state.temperatureC, state.unit, 0)}, ${state.relativeHumidity}% RH, Wind ${formatWindSpeed(state.windSpeedKmh, state.unit)}\n`;
    shareText += `ELS: ${elsVal}/100 (${elsCat}) | ${multi}\n`;
    if (state.airQualityIndex != null) {
      shareText += `AQI: ${state.airQualityIndex}\n`;
    }
    if (lastComputedZones && lastComputedZones.length > 0) {
      shareText += `\nAdjusted Training Paces (${paceUnit}):\n`;
      lastComputedZones.forEach(z => {
        shareText += `- ${z.def.shortName}: ${formatPaceNoUnit(z.adjMin, state.unit)} - ${formatPaceNoUnit(z.adjMax, state.unit)} ${paceUnit}\n`;
      });
    }
    shareText += `\nPredicted Race Times:\n`;
    shareText += `- 5K: ${document.getElementById('equiv-5k')?.textContent} (${document.getElementById('equiv-5k-weather')?.textContent})\n`;
    shareText += `- 10K: ${document.getElementById('equiv-10k')?.textContent} (${document.getElementById('equiv-10k-weather')?.textContent})\n`;
    shareText += `- Half: ${document.getElementById('equiv-half')?.textContent} (${document.getElementById('equiv-half-weather')?.textContent})\n`;
    shareText += `- Full: ${document.getElementById('equiv-full')?.textContent} (${document.getElementById('equiv-full-weather')?.textContent})\n`;
    shareText += `\nCoaching: ${document.getElementById('coaching-pacing')?.textContent?.trim() || ''}\n`;
    shareText += `============================`;

    try {
      await navigator.clipboard.writeText(shareText);
      showToast('Pacing card copied to clipboard!', { durationMs: 2500 });
    } catch {
      showToast('Could not copy automatically — please copy manually.', { durationMs: 3500 });
    }
  });

  document.getElementById('share-link-btn')?.addEventListener('click', async () => {
    const query = encodeStateToQuery(state);
    const shareUrl = `${window.location.origin}${window.location.pathname}${query}`;
    window.history.replaceState(null, '', shareUrl);

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'ThermaPace VDOT — Weather-Adjusted Pacing',
          text: 'Check out my weather-adjusted running paces on ThermaPace:',
          url: shareUrl
        });
        return;
      } catch {
        // User cancelled or share unsupported — fall back to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Shareable link copied to clipboard!', { durationMs: 2800 });
    } catch {
      showToast('URL updated in address bar — copy to share!', { durationMs: 3000 });
    }
  });

  // --- Feedback Loop ---
  const feedbackBtn = document.getElementById('feedback-btn');
  const feedbackPanel = document.getElementById('feedback-panel');
  if (feedbackBtn && feedbackPanel) {
    feedbackBtn.addEventListener('click', () => {
      feedbackPanel.classList.toggle('hidden');
    });

    feedbackPanel.querySelectorAll<HTMLButtonElement>('#feedback-options button').forEach(btn => {
      btn.addEventListener('click', () => {
        const fb = btn.getAttribute('data-fb');
        let entries: Array<Record<string, unknown>> = [];
        try {
          const parsed = JSON.parse(localStorage.getItem('thermapace_feedback') || '[]');
          if (Array.isArray(parsed)) entries = parsed;
        } catch {
          entries = [];
        }
        entries.push({
          els: document.getElementById('advisory-penalty-pct')?.textContent,
          recommendation: document.getElementById('advisory-level-label')?.textContent,
          feedback: fb,
          ts: Date.now()
        });
        if (entries.length > 50) entries.splice(0, entries.length - 50);
        try {
          localStorage.setItem('thermapace_feedback', JSON.stringify(entries));
        } catch {
          // Ignore storage quota or private-mode errors
        }

        const status = document.getElementById('feedback-status');
        if (status) {
          if (fb === 'accurate') {
            status.textContent = 'Thanks! Glad it was helpful.';
            status.className = 'text-xs text-emerald-400 mt-1.5 font-mono';
          } else {
            status.textContent = "Noted — we'll use this to improve.";
            status.className = 'text-xs text-amber-400 mt-1.5 font-mono';
          }

          if (entries.length >= 10) {
            const conserv = entries.filter((e: any) => e.feedback === 'conservative').length;
            const aggr = entries.filter((e: any) => e.feedback === 'aggressive').length;
            if (conserv > entries.length * 0.6) {
              status.textContent +=
                ' Pattern: recommendations tend too conservative. Consider setting Heat Tolerance to High.';
            } else if (aggr > entries.length * 0.6) {
              status.textContent +=
                ' Pattern: recommendations tend too aggressive. Consider setting Heat Tolerance to Low.';
            }
          }
        }

        setTimeout(() => {
          feedbackPanel.classList.add('hidden');
        }, 3000);
      });
    });
  }

  document.getElementById('no-performance-nudge-btn')?.addEventListener('click', () => {
    switchTab('config');
  });

  // --- Online / Offline Status Banner ---
  const offlineBanner = document.getElementById('offline-banner');
  function updateOnlineStatus(): void {
    if (offlineBanner) {
      offlineBanner.classList.toggle('hidden', navigator.onLine !== false);
    }
  }
  window.addEventListener('online', updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);
  updateOnlineStatus();

  // --- Service Worker Registration with Update Toast ---
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('sw.js')
        .then(reg => {
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                showToast('A new version of ThermaPace is ready.', {
                  actionLabel: 'Reload',
                  onAction: () => window.location.reload(),
                  durationMs: 0
                });
              }
            });
          });
        })
        .catch(() => {
          // SW registration skipped in dev/unsupported environments
        });
    });
  }

  // --- Initial Hydration ---
  loadStateFromStorage(state);
  const fromQuery = applyQueryToState(window.location.search, state);
  const savedRaceSeconds = state.hours * 3600 + state.minutes * 60 + state.seconds;
  if (!(state.distanceMeters > 0 && savedRaceSeconds > 0)) {
    state.activeTab = 'insights';
  } else if (fromQuery) {
    state.activeTab = 'paces';
  }

  syncSlidersFromState();
  renderRecentCities();
  if (state.locationName) {
    setWeatherStatus(state.locationName, 'slate', false);
  }
  switchTab(state.activeTab || 'config', !fromQuery);
  recalculate(!fromQuery);
  if (fromQuery) {
    showToast('Viewing shared link — your saved settings are unchanged until you edit.', {
      durationMs: 4500
    });
  }

  return { state, recalculate, switchTab };
}

// Auto-boot in browser environments
if (typeof document !== 'undefined' && document.getElementById('main-content')) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      initApp();
    });
  } else {
    initApp();
  }
}
