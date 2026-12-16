// Pure-ish DOM rendering layer for ThermaPace VDOT.
import {
  buildForecastSummaries,
  calculateEnvironmentalLoad,
  calculateVDOT,
  computeTrainingZones,
  findBestForecastHour,
  generateActions,
  getConfidence,
  getDistancePaceMultiplier,
  getEasyPaceSecPerKm,
  getELSCategory,
  getEquivTimeForVDOT,
  getRecommendationDetail,
  TRAINING_TYPES,
  type ComputedZone,
  type ELSColor,
  type ELSResult,
  type ForecastHourSummary,
  type RecommendationLevel,
  type TrainingTypeId
} from '../engine.js';
import {
  durationToFormattedTime,
  formatPaceNoUnit,
  formatTemperatureDual,
  formatTemperatureSingle,
  formatWindSpeed,
  getAQICategory,
  getAQIHealthNote,
  getDewPointLabel,
  getRunnerLevel
} from '../format.js';
import { renderIcons } from '../icons.js';
import type { AppState, SavedScenario } from '../state.js';
import { renderPaceShiftChart } from './chart.js';
import { animateCountUp, animateDewPoint } from './components.js';

const RECOMMENDATIONS: Record<
  RecommendationLevel,
  { label: string; color: string; bgClass: string }
> = {
  recommended: {
    label: 'Recommended',
    color: 'emerald',
    bgClass: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
  },
  acceptable: {
    label: 'Acceptable',
    color: 'cyan',
    bgClass: 'bg-brand-accent/10 border-brand-accent/30 text-brand-accent'
  },
  modify: {
    label: 'Modify',
    color: 'amber',
    bgClass: 'bg-amber-500/10 border-amber-500/30 text-amber-400'
  },
  avoid: {
    label: 'Avoid Today',
    color: 'rose',
    bgClass: 'bg-rose-500/10 border-rose-500/30 text-rose-400'
  }
};

const ELS_TEXT_COLOR: Record<ELSColor, string> = {
  emerald: 'text-emerald-400',
  cyan: 'text-brand-accent',
  amber: 'text-amber-400',
  orange: 'text-orange-400',
  rose: 'text-rose-400'
};

const ELS_BAR_COLOR: Record<ELSColor, string> = {
  emerald: 'bg-emerald-500',
  cyan: 'bg-cyan-500',
  amber: 'bg-amber-500',
  orange: 'bg-orange-500',
  rose: 'bg-rose-500'
};

export interface RenderCallbacks {
  onSelectWorkout: (workout: TrainingTypeId) => void;
  onPreviewForecastHour: (summary: ForecastHourSummary) => void;
  onRemoveScenario: (id: string) => void;
}

function setText(id: string, text: string): void {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

export function updateAQIDisplay(aqi: number | null): void {
  const aqiVal = document.getElementById('aqi-val');
  const aqiLabel = document.getElementById('aqi-label');
  const aqiNote = document.getElementById('aqi-note');
  if (!aqiVal || !aqiLabel) return;

  const { category, color } = getAQICategory(aqi);
  const healthNote = getAQIHealthNote(aqi);

  if (aqi !== null && aqi !== undefined) {
    aqiVal.textContent = String(aqi);
    aqiVal.className = `font-extrabold font-mono text-base ${color}`;
    aqiLabel.textContent = category;
    aqiLabel.className = `block text-xs font-bold mt-1 ${color}`;
    if (aqiNote) {
      aqiNote.textContent = healthNote;
      aqiNote.classList.remove('hidden');
    }
  } else {
    aqiVal.textContent = '--';
    aqiVal.className = 'font-extrabold font-mono text-white text-base';
    aqiLabel.textContent = 'AQI unavailable';
    aqiLabel.className = 'block text-xs font-bold text-slate-400 mt-1';
    if (aqiNote) {
      aqiNote.textContent = '';
      aqiNote.classList.add('hidden');
    }
  }
}

export function updateSliderDisplays(state: AppState): void {
  setText('temp-display', formatTemperatureDual(state.temperatureC, state.unit, 0));
  setText('humidity-display', `${state.relativeHumidity}%`);
  setText('wind-display', formatWindSpeed(state.windSpeedKmh, state.unit));
  setText('cloud-display', `${state.cloudCover}%`);

  const windMin = document.getElementById('wind-min-label');
  const windMax = document.getElementById('wind-max-label');
  if (windMin) windMin.textContent = state.unit === 'imperial' ? '0 mph' : '0';
  if (windMax) windMax.textContent = state.unit === 'imperial' ? '37 mph' : '60';

  const tempMin = document.getElementById('temp-min-label');
  const tempMax = document.getElementById('temp-max-label');
  if (tempMin) tempMin.textContent = state.unit === 'imperial' ? '32°F' : '0°C';
  if (tempMax) tempMax.textContent = state.unit === 'imperial' ? '122°F' : '50°C';
}

export function updateDistanceHelper(meters: number, unit: AppState['unit']): void {
  const miles = (meters / 1609.344).toFixed(2);
  const km = (meters / 1000).toFixed(2);
  setText(
    'distance-helper',
    unit === 'metric' ? `${km} km (${miles} miles)` : `${miles} miles (${km} km)`
  );
}

export function renderScenariosCompare(
  scenarios: SavedScenario[],
  unit: AppState['unit'],
  onRemove: (id: string) => void
): void {
  const section = document.getElementById('scenarios-section');
  const grid = document.getElementById('scenarios-grid');
  const countBadge = document.getElementById('scenarios-count');
  if (!section || !grid) return;

  if (countBadge) countBadge.textContent = `${scenarios.length}/3`;

  if (scenarios.length === 0) {
    section.classList.add('hidden');
    grid.innerHTML = '';
    return;
  }

  section.classList.remove('hidden');
  const paceUnit = unit === 'metric' ? '/km' : '/mi';

  grid.innerHTML = scenarios
    .map(sc => {
      const colorCls = ELS_TEXT_COLOR[sc.color as ELSColor] || 'text-slate-300';
      const tempText = formatTemperatureSingle(sc.temperatureC, unit, 0);
      const windText = formatWindSpeed(sc.windSpeedKmh, unit);
      return `
        <div class="bg-slate-900/50 border border-slate-800/80 rounded-xl p-4 flex flex-col gap-3 shadow-inner relative">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <h4 class="text-xs font-black text-white truncate" title="${sc.label}">${sc.label}</h4>
              <p class="text-[11px] text-slate-400 font-mono mt-0.5">${tempText} · ${sc.relativeHumidity}% RH · ${windText}</p>
            </div>
            <button type="button" data-remove-scenario="${sc.id}" aria-label="Remove scenario ${sc.label}" class="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition cursor-pointer shrink-0">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
          <div class="flex items-baseline justify-between border-y border-slate-800/60 py-2">
            <div>
              <span class="text-[10px] font-bold text-slate-400 uppercase block">ELS</span>
              <span class="text-lg font-black font-mono ${colorCls}">${sc.els}</span>
              <span class="text-[10px] font-bold ${colorCls} ml-1">${sc.category}</span>
            </div>
            <div class="text-right">
              <span class="text-[10px] font-bold text-slate-400 uppercase block">Penalty</span>
              <span class="text-xs font-mono font-bold text-brand-amberAccent">x${sc.m_pace.toFixed(3)}</span>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2 text-[11px] font-mono">
            <div>
              <span class="text-slate-400 block">5K Adj</span>
              <span class="text-white font-bold">${sc.equiv5kSec ? durationToFormattedTime(sc.equiv5kSec) : '--:--'}</span>
            </div>
            <div>
              <span class="text-slate-400 block">Marathon Adj</span>
              <span class="text-white font-bold">${sc.equivFullSec ? durationToFormattedTime(sc.equivFullSec) : '--:--'}</span>
            </div>
            <div>
              <span class="text-slate-400 block">Easy Pace</span>
              <span class="text-brand-accent font-bold">${sc.easyPaceSecKm ? `${formatPaceNoUnit(sc.easyPaceSecKm, unit)} ${paceUnit}` : '--:--'}</span>
            </div>
            <div>
              <span class="text-slate-400 block">Threshold</span>
              <span class="text-amber-400 font-bold">${sc.thresholdPaceSecKm ? `${formatPaceNoUnit(sc.thresholdPaceSecKm, unit)} ${paceUnit}` : '--:--'}</span>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  grid.querySelectorAll<HTMLButtonElement>('[data-remove-scenario]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-remove-scenario');
      if (id) onRemove(id);
    });
  });

  renderIcons(grid);
}

function renderWeatherAndAdvice(
  state: AppState,
  weather: ELSResult,
  hasPerformance: boolean,
  easyPaceSecPerKm: number | null,
  callbacks: RenderCallbacks
): void {
  const { els, category: elsCategory, color: elsColor, t_dp, m_pace } = weather;

  // Cancelable Dew Point display
  animateDewPoint(document.getElementById('dew-point-val'), t_dp, state.unit, 180);

  // Multiplier badge
  const badgeEl = document.getElementById('current-multiplier-badge');
  if (badgeEl) {
    badgeEl.textContent = `x${m_pace.toFixed(3)} Penalty`;
    badgeEl.classList.remove('pulse-glow');
    void badgeEl.offsetWidth;
    badgeEl.classList.add('pulse-glow');
  }

  // Dew Point Category Label
  const dewLabelEl = document.getElementById('dew-point-label');
  if (dewLabelEl) {
    const dpInfo = getDewPointLabel(t_dp);
    dewLabelEl.textContent = dpInfo.label;
    dewLabelEl.className = `block text-xs font-bold ${dpInfo.colorClass} mt-1`;
  }

  // Environmental Load Score display (Setup card)
  setText('metric-title-indicator', 'Environmental Load');
  animateCountUp(document.getElementById('wiv-val'), els, 200, 0);

  const elsLabelEl = document.getElementById('wiv-label');
  if (elsLabelEl) {
    elsLabelEl.textContent = elsCategory;
    elsLabelEl.className = `block text-xs font-bold ${ELS_TEXT_COLOR[elsColor]} mt-1`;
  }

  // ELS breakdown display
  const breakdownEl = document.getElementById('els-breakdown');
  if (breakdownEl) {
    const windSign = weather.wind > 0 ? '-' : '';
    const solarSuffix = state.isDay ? '' : ' (night)';
    breakdownEl.innerHTML = `
      <span class="text-orange-400">Heat +${weather.heat}</span>
      <span class="text-amber-400">Humidity +${weather.humidity}</span>
      <span class="text-cyan-400">Wind ${windSign}${weather.wind}</span>
      <span class="text-yellow-400">Solar +${weather.solar}${solarSuffix}</span>
    `;
  }

  // Advisory meter
  setText('advisory-penalty-pct', String(els));
  const progressBar = document.getElementById('advisory-progress-bar');
  const levelLabel = document.getElementById('advisory-level-label');
  if (progressBar) {
    progressBar.style.width = `${els}%`;
    progressBar.className = `${ELS_BAR_COLOR[elsColor]} h-full rounded-full transition-all duration-300`;
  }
  if (levelLabel) {
    levelLabel.textContent = elsCategory;
    levelLabel.className = `block text-xs font-black ${ELS_TEXT_COLOR[elsColor]} mt-1 uppercase font-mono tracking-wide`;
  }

  // Coaching texts generator (FIXED: no more "sec/sec/km" typo)
  const isMetric = state.unit === 'metric';
  const conversion = isMetric ? 1.0 : 1.609344;
  const shiftUnitAbbr = isMetric ? 'sec/km' : 'sec/mi';
  const baseSec = easyPaceSecPerKm ?? 320;
  const shiftMin = Math.round((m_pace - 1) * baseSec * 0.9 * conversion);
  const shiftMax = Math.round((m_pace - 1) * baseSec * 1.1 * conversion);

  setText(
    'chart-description-text',
    isMetric
      ? 'Seconds per km the heat adds to each pace zone.'
      : 'Seconds per mile the heat adds to each pace zone.'
  );

  let pacingText =
    '<p class="text-slate-300 font-bold">Hold targets exactly.</p><p class="text-slate-400 mt-1">No compensation necessary.</p>';
  let hydrationText = isMetric
    ? '<p class="text-slate-300 font-bold">Normal fluid intake.</p><p class="text-slate-400 mt-1">300-500ml/hr, sodium after key efforts.</p>'
    : '<p class="text-slate-300 font-bold">Normal fluid intake.</p><p class="text-slate-400 mt-1">10-16 oz (300-500ml)/hr, sodium after key efforts.</p>';

  if (state.airQualityIndex != null && state.airQualityIndex > 200) {
    pacingText = `<p class="text-rose-400 font-bold">AIR QUALITY ALERT (AQI ${state.airQualityIndex}) — Move indoors.</p><p class="text-slate-400 mt-1">Avoid outdoor exertion regardless of temperature.</p>`;
  } else if (state.airQualityIndex != null && state.airQualityIndex > 150) {
    pacingText = `<p class="text-orange-400 font-bold">UNHEALTHY AIR (AQI ${state.airQualityIndex}) — Reduce intensity &amp; duration.</p><p class="text-slate-400 mt-1">Keep effort easy or move to a treadmill.</p>`;
  } else if (els > 20 && els <= 40) {
    pacingText = `<p class="text-slate-300 font-bold">Slow steady-state by ${shiftMin}-${shiftMax} ${shiftUnitAbbr}.</p><p class="text-slate-400 mt-1">Run by effort (RPE), not rigid pace targets.</p>`;
    hydrationText = isMetric
      ? '<p class="text-slate-300 font-bold">500-750ml/hr with electrolytes.</p><p class="text-slate-400 mt-1">Pre-hydrate, sodium mandatory.</p>'
      : '<p class="text-slate-300 font-bold">16-24 oz (500-750ml)/hr with electrolytes.</p><p class="text-slate-400 mt-1">Pre-hydrate, sodium mandatory.</p>';
  } else if (els > 40 && els <= 60) {
    pacingText = `<p class="text-amber-400 font-bold">HIGH STRAIN — de-escalate by ${shiftMin}-${shiftMax} ${shiftUnitAbbr}.</p><p class="text-slate-400 mt-1">Split intervals into shorter segments. Run by RPE only.</p>`;
    hydrationText = isMetric
      ? '<p class="text-amber-400 font-bold">750-1000ml/hr, 600-1000mg sodium.</p><p class="text-slate-400 mt-1">Electrolyte replacement mandatory. Monitor weight loss.</p>'
      : '<p class="text-amber-400 font-bold">24-34 oz (750-1000ml)/hr, 600-1000mg sodium.</p><p class="text-slate-400 mt-1">Electrolyte replacement mandatory. Monitor weight loss.</p>';
  } else if (els > 60) {
    pacingText =
      '<p class="text-rose-400 font-bold">DANGER — ignore paces entirely.</p><p class="text-slate-400 mt-1">Move indoors or cap at 45 min. HR-only training.</p>';
    hydrationText =
      '<p class="text-rose-400 font-bold">Ice-slurry pre-cooling, strict electrolytes.</p><p class="text-slate-400 mt-1">Max sweat capacity reached. 45 min workout cap.</p>';
  }

  const pacingEl = document.getElementById('coaching-pacing');
  const hydrationEl = document.getElementById('coaching-hydration');
  if (pacingEl) pacingEl.innerHTML = pacingText;
  if (hydrationEl) hydrationEl.innerHTML = hydrationText;

  // Populate Selectable Training Recommendations Grid
  const recsGrid = document.getElementById('recommendations-grid');
  if (recsGrid) {
    let recsHtml = '';
    TRAINING_TYPES.forEach((type, index) => {
      const { level, aqiOverride } = getRecommendationDetail(
        els,
        type.id,
        state.heatTolerance,
        state.airQualityIndex
      );
      const conf = getConfidence(els, type.id);
      const recConfig = RECOMMENDATIONS[level];
      const isSelected = state.selectedWorkout === type.id;
      const ringClass = isSelected
        ? 'ring-2 ring-white/80 shadow-lg shadow-brand-accent/15 scale-[1.02]'
        : 'opacity-85 hover:opacity-100';

      recsHtml += `
        <button type="button" data-workout="${type.id}" aria-pressed="${isSelected}"
          class="stagger-card flex flex-col items-center text-center p-3 rounded-xl border ${recConfig.bgClass} ${ringClass} transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-accent"
          style="animation-delay: ${index * 45}ms">
          <i data-lucide="${type.icon}" class="w-5 h-5 mb-1.5 opacity-90"></i>
          <span class="text-xs font-black uppercase tracking-wide">${type.name}</span>
          <span class="text-xs font-bold mt-1">${recConfig.label}</span>
          <span class="text-[11px] font-mono mt-0.5 opacity-75">${conf}% conf${aqiOverride ? ' · AQI' : ''}</span>
        </button>
      `;
    });
    recsGrid.innerHTML = recsHtml;
    recsGrid.querySelectorAll<HTMLButtonElement>('[data-workout]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-workout') as TrainingTypeId;
        if (id) callbacks.onSelectWorkout(id);
      });
    });
    renderIcons(recsGrid);
  }

  // Populate Action Cards tailored to the SELECTED workout + AQI
  const activeWorkoutCfg =
    TRAINING_TYPES.find(t => t.id === state.selectedWorkout) || TRAINING_TYPES[0];
  const activeRecDetail = getRecommendationDetail(
    els,
    activeWorkoutCfg.id,
    state.heatTolerance,
    state.airQualityIndex
  );
  const actions = generateActions(
    els,
    m_pace,
    activeWorkoutCfg.name,
    activeRecDetail.level,
    easyPaceSecPerKm,
    state.unit,
    state.airQualityIndex
  );

  const actionsContainer = document.getElementById('actions-container');
  const actionsList = document.getElementById('actions-list');
  setText('actions-workout-label', activeWorkoutCfg.name);
  if (actionsContainer && actionsList && actions.length > 0) {
    actionsContainer.style.display = '';
    const iconMap: Record<string, string> = {
      pace: 'gauge',
      swap: 'refresh-cw',
      hydration: 'droplets',
      timing: 'clock',
      duration: 'timer',
      aqi: 'alert-triangle'
    };
    const colorMap: Record<string, string> = {
      pace: 'text-amber-400',
      swap: 'text-rose-400',
      hydration: 'text-cyan-400',
      timing: 'text-emerald-400',
      duration: 'text-orange-400',
      aqi: 'text-purple-400'
    };
    actionsList.innerHTML = actions
      .map(
        a => `
      <div class="flex items-center gap-2 text-xs text-slate-300 font-medium">
        <i data-lucide="${iconMap[a.type] || 'info'}" class="w-3.5 h-3.5 ${colorMap[a.type] || 'text-slate-400'} shrink-0"></i>
        <span>${a.text}</span>
      </div>
    `
      )
      .join('');
    renderIcons(actionsList);
  } else if (actionsContainer) {
    actionsContainer.style.display = 'none';
  }

  // Progressive Disclosure "Why?" section (respects metric/imperial!)
  setText('why-heat', `+${weather.heat}`);
  setText('why-humidity', `+${weather.humidity}`);
  setText('why-wind', `-${weather.wind}`);
  setText('why-solar', `+${weather.solar}`);
  setText('why-els', String(els));
  setText('why-temp', formatTemperatureSingle(state.temperatureC, state.unit, 0));
  setText('why-rh', `${state.relativeHumidity}%`);
  setText('why-dp', formatTemperatureSingle(t_dp, state.unit, 1));
  setText('why-wind-val', formatWindSpeed(state.windSpeedKmh, state.unit));
  setText('why-cloud', `${state.cloudCover}%${state.isDay ? '' : ' (night)'}`);
  setText('why-mpace', `x${m_pace.toFixed(3)}`);

  // Hourly Forecast Timeline (interactive click-to-preview + fixed best-time category!)
  renderForecastTimeline(state, callbacks.onPreviewForecastHour);

  // Forecast Preview Banner
  const previewBanner = document.getElementById('forecast-preview-banner');
  const previewLabel = document.getElementById('forecast-preview-label');
  if (previewBanner && previewLabel) {
    if (state.previewHourIndex !== null && state.forecast) {
      const hrIso = state.forecast.time[state.previewHourIndex] || '';
      const hrMatch = hrIso.match(/T(\d{2}:\d{2})/);
      const timeStr = hrMatch ? hrMatch[1] : `${state.previewHourIndex}:00`;
      previewLabel.textContent = `Simulating ${timeStr} forecast (${formatTemperatureSingle(state.temperatureC, state.unit, 0)}, ${state.relativeHumidity}% RH)`;
      previewBanner.classList.remove('hidden');
    } else {
      previewBanner.classList.add('hidden');
    }
  }

  // Nudge banner visibility (shown only when no race time entered)
  const nudgeEl = document.getElementById('no-performance-nudge');
  if (nudgeEl) nudgeEl.classList.toggle('hidden', hasPerformance);
}

function renderForecastTimeline(
  state: AppState,
  onPreviewHour: (summary: ForecastHourSummary) => void
): void {
  const forecastSection = document.getElementById('forecast-section');
  const forecastTimeline = document.getElementById('forecast-timeline');
  const bestTimeText = document.getElementById('best-time-text');
  if (!forecastSection || !forecastTimeline || !bestTimeText) return;

  if (!state.forecast || !state.forecast.time?.length) {
    forecastSection.style.display = 'none';
    return;
  }

  forecastSection.style.display = '';
  const currentHour = state.forecastCurrentHour ?? new Date().getHours();
  const summaries = buildForecastSummaries(state.forecast, currentHour);
  const best = findBestForecastHour(summaries, 5, 21);

  forecastTimeline.innerHTML = summaries
    .map(s => {
      const barColor = ELS_BAR_COLOR[s.elsResult.color];
      const isSelected = state.previewHourIndex === s.index;
      const ringCls = isSelected
        ? 'ring-2 ring-white bg-slate-800/80 rounded-md p-0.5'
        : s.isNow
          ? 'ring-1 ring-brand-accent rounded-md p-0.5'
          : 'p-0.5 hover:bg-slate-800/50 rounded-md';
      const opacity = s.isPast && !isSelected ? 'opacity-35' : '';
      const barHeight = Math.max(6, s.elsResult.els);
      const aqiPart = s.aqi != null ? ` · AQI ${s.aqi}` : '';
      const title = `${String(s.hour).padStart(2, '0')}:00 — ELS ${s.elsResult.els} (${s.elsResult.category}) · ${formatTemperatureSingle(s.tempC, state.unit, 0)}, ${s.rh}%${aqiPart}. Click to preview.`;

      return `
        <button type="button" data-forecast-idx="${s.index}" title="${title}"
          aria-label="${title}" aria-pressed="${isSelected}"
          class="flex flex-col items-center gap-0.5 sm:gap-1 ${opacity} ${ringCls} transition cursor-pointer bg-transparent border-none focus:outline-none focus:ring-2 focus:ring-brand-accent">
          <div class="w-full bg-slate-900 rounded-sm relative h-8 sm:h-11 overflow-hidden">
            <div class="${barColor} rounded-sm absolute bottom-0 w-full transition-all" style="height: ${barHeight}%;"></div>
          </div>
          <span class="text-[10px] sm:text-xs font-mono font-bold ${isSelected ? 'text-white' : s.isNow ? 'text-brand-accent' : 'text-slate-400'}">${s.hour}h</span>
        </button>
      `;
    })
    .join('');

  forecastTimeline.querySelectorAll<HTMLButtonElement>('[data-forecast-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-forecast-idx'));
      const summary = summaries.find(s => s.index === idx);
      if (summary) onPreviewHour(summary);
    });
  });

  if (best) {
    const bestFormatted = `${String(best.hour).padStart(2, '0')}:00`;
    const bestCat = getELSCategory(best.elsResult.els);
    bestTimeText.textContent = `Best window to run: ${bestFormatted} (ELS ${best.elsResult.els} — ${bestCat.category})`;
    bestTimeText.className = `text-xs font-bold ${ELS_TEXT_COLOR[bestCat.color]}`;
  } else {
    bestTimeText.textContent = 'Best window to run: --';
    bestTimeText.className = 'text-xs font-bold text-slate-400';
  }
}

export function resetPerformanceOutputs(state: AppState): void {
  renderPaceShiftChart(null, state.unit);
  setText('vdot-score', '--');
  const runnerLevelEl = document.getElementById('runner-level');
  if (runnerLevelEl) {
    runnerLevelEl.textContent = 'Input Needed';
    runnerLevelEl.className =
      'inline-block px-2.5 py-1 bg-slate-800 text-slate-400 text-xs font-black tracking-wide rounded-lg border border-slate-700/80 self-center uppercase font-mono';
  }
  setText(
    'vdot-description',
    'Start by entering your race distance and time above to see your VDOT level and get personalized pacing recommendations.'
  );
  const tbody = document.getElementById('zones-table-body');
  if (tbody) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="px-6 py-10 text-center text-slate-400 font-bold italic bg-[#121B2E]">
          Please enter a valid race distance and race performance time to calculate target paces.
        </td>
      </tr>
    `;
  }
  const cards = document.getElementById('zones-cards-container');
  if (cards) {
    cards.innerHTML = `
      <div class="py-10 text-center text-slate-400 font-bold italic">
        Please enter a valid race distance and race performance time to calculate target paces.
      </div>
    `;
  }
  ['equiv-5k', 'equiv-10k', 'equiv-half', 'equiv-full'].forEach(id => setText(id, '--:--'));
  ['equiv-5k-weather', 'equiv-10k-weather', 'equiv-half-weather', 'equiv-full-weather'].forEach(
    id => setText(id, 'Adj: --')
  );
  [
    'split-base-e', 'split-base-m', 'split-base-t', 'split-base-i', 'split-base-r',
    'split-adj-e', 'split-adj-m', 'split-adj-t', 'split-adj-i', 'split-adj-r'
  ].forEach(id => setText(id, '--:--'));
}

export function renderAll(
  state: AppState,
  callbacks: RenderCallbacks
): { weather: ELSResult; zones: ComputedZone[] | null; vdot: number | null } {
  const vdotCircle = document.getElementById('vdot-circle');
  if (vdotCircle) {
    vdotCircle.classList.remove('compute-pulse');
    void vdotCircle.offsetWidth;
    vdotCircle.classList.add('compute-pulse');
  }

  const totalSeconds = state.hours * 3600 + state.minutes * 60 + state.seconds;
  const totalMinutes = totalSeconds / 60;
  const hasPerformance = state.distanceMeters > 0 && totalSeconds > 0;

  const weather = calculateEnvironmentalLoad(
    state.temperatureC,
    state.relativeHumidity,
    state.windSpeedKmh,
    state.cloudCover,
    state.isDay
  );

  const vdot = hasPerformance ? calculateVDOT(state.distanceMeters, totalMinutes) : null;
  const easyPaceSecPerKm = vdot != null ? getEasyPaceSecPerKm(vdot) : null;

  updateSliderDisplays(state);
  updateDistanceHelper(state.distanceMeters, state.unit);
  updateAQIDisplay(state.airQualityIndex);
  renderWeatherAndAdvice(state, weather, hasPerformance, easyPaceSecPerKm, callbacks);
  renderScenariosCompare(state.scenarios, state.unit, callbacks.onRemoveScenario);

  if (!hasPerformance || vdot === null || !Number.isFinite(vdot) || vdot <= 0) {
    resetPerformanceOutputs(state);
    return { weather, zones: null, vdot: null };
  }

  // VDOT Score & Level
  animateCountUp(document.getElementById('vdot-score'), vdot, 300, vdot % 1 === 0 ? 0 : 1);
  const level = getRunnerLevel(vdot);
  const runnerLevelEl = document.getElementById('runner-level');
  if (runnerLevelEl) {
    runnerLevelEl.textContent = level.name;
    runnerLevelEl.classList.remove('fade-swap');
    void runnerLevelEl.offsetWidth;
    runnerLevelEl.classList.add('fade-swap');
    if (vdot < 45) {
      runnerLevelEl.className =
        'inline-block px-2.5 py-1 bg-slate-800 text-slate-300 text-xs font-black tracking-wide rounded-lg border border-slate-700 self-center uppercase font-mono';
    } else if (vdot < 55) {
      runnerLevelEl.className =
        'inline-block px-2.5 py-1 bg-indigo-500/10 text-indigo-400 text-xs font-black tracking-wide rounded-lg border border-indigo-500/20 self-center uppercase font-mono';
    } else if (vdot < 65) {
      runnerLevelEl.className =
        'inline-block px-2.5 py-1 bg-brand-accent/10 text-brand-accent text-xs font-black tracking-wide rounded-lg border border-brand-accent/25 self-center uppercase font-mono shadow-md shadow-brand-accent/5';
    } else {
      runnerLevelEl.className =
        'inline-block px-2.5 py-1 bg-rose-500/10 text-rose-400 text-xs font-black tracking-wide rounded-lg border border-rose-500/20 self-center uppercase font-mono';
    }
  }
  setText('vdot-description', level.desc);

  // Equivalent race times
  const m_pace = weather.m_pace;
  const equivDistances: Array<[string, number]> = [
    ['5k', 5000],
    ['10k', 10000],
    ['half', 21097.5],
    ['full', 42195]
  ];
  equivDistances.forEach(([key, meters]) => {
    const mins = getEquivTimeForVDOT(vdot, meters);
    setText(`equiv-${key}`, durationToFormattedTime(mins * 60));
    setText(
      `equiv-${key}-weather`,
      `Adj: ${durationToFormattedTime(mins * 60 * getDistancePaceMultiplier(m_pace, meters))}`
    );
  });

  // Training Zones (E, M, T, I, R)
  const zones = computeTrainingZones(vdot, m_pace);

  const uSuffix = state.unit === 'metric' ? ' (/km)' : ' (/mi)';
  const sSuffix = state.unit === 'metric' ? ' (km/h)' : ' (mph)';
  if (state.viewMode === 'pace') {
    setText('th-baseline', `Baseline${uSuffix}`);
    setText('th-adjusted', `Adjusted${uSuffix}`);
    setText('th-shift', 'Pace Shift');
  } else {
    setText('th-baseline', `Baseline${sSuffix}`);
    setText('th-adjusted', `Adjusted${sSuffix}`);
    setText('th-shift', 'Speed Shift');
  }

  let zonesHtml = '';
  let zonesCardsHtml = '';

  zones.forEach((zone, index) => {
    let baselineStr: string;
    let adjStr: string;
    let shiftStr: string;

    if (state.viewMode === 'pace') {
      baselineStr = `${formatPaceNoUnit(zone.baseMin, state.unit)} - ${formatPaceNoUnit(zone.baseMax, state.unit)}`;
      adjStr = `${formatPaceNoUnit(zone.adjMin, state.unit)} - ${formatPaceNoUnit(zone.adjMax, state.unit)}`;
      const conversion = state.unit === 'metric' ? 1.0 : 1.609344;
      const shiftMin = Math.round((zone.adjMin - zone.baseMin) * conversion);
      const shiftMax = Math.round((zone.adjMax - zone.baseMax) * conversion);
      const unitLabel = state.unit === 'metric' ? 's/km' : 's/mi';
      shiftStr = shiftMin === 0 ? 'Ideal' : `+${shiftMin} to +${shiftMax} ${unitLabel}`;
    } else {
      const factor = 0.06 * (state.unit === 'metric' ? 1.0 : 0.621371);
      const speedBaseMin = zone.velMin * factor;
      const speedBaseMax = zone.velMax * factor;
      const speedAdjMin = (zone.velMin / m_pace) * factor;
      const speedAdjMax = (zone.velMax / m_pace) * factor;
      baselineStr = `${speedBaseMin.toFixed(1)} - ${speedBaseMax.toFixed(1)}`;
      adjStr = `${speedAdjMin.toFixed(1)} - ${speedAdjMax.toFixed(1)}`;
      const unitLabel = state.unit === 'metric' ? 'km/h' : 'mph';
      shiftStr =
        m_pace <= 1.0
          ? 'Ideal'
          : `${(speedAdjMin - speedBaseMin).toFixed(1)} to ${(speedAdjMax - speedBaseMax).toFixed(1)} ${unitLabel}`;
    }

    zonesHtml += `
      <tr class="hover:bg-slate-800/40 border-b border-slate-700 transition duration-100 animate-update" style="animation-delay: ${index * 35}ms">
        <td class="px-5 py-3.5">
          <span class="block font-black text-white text-[13px]" tabindex="0" data-tip="${zone.def.purpose}">${zone.def.name}</span>
        </td>
        <td class="px-4 py-3.5 text-center font-mono font-black text-slate-300 bg-slate-900/20">${Math.round(zone.def.pMin * 100)}% - ${Math.round(zone.def.pMax * 100)}%</td>
        <td class="px-4 py-3.5 text-right font-mono font-extrabold text-slate-100">${baselineStr}</td>
        <td class="px-4 py-3.5 text-right bg-brand-amberAccent/5 font-mono font-black text-brand-amberAccent">${adjStr}</td>
        <td class="px-5 py-3.5 text-center">
          <span class="inline-block px-2.5 py-1 rounded-lg font-mono font-black text-xs ${m_pace > 1.0 ? 'bg-brand-amberAccent/10 text-brand-amberAccent border border-brand-amberAccent/20' : 'bg-slate-800 text-slate-400 border border-slate-700/60'}">
            ${shiftStr}
          </span>
        </td>
      </tr>
    `;

    const shiftBadgeClass =
      m_pace > 1.0
        ? 'bg-brand-amberAccent/15 text-brand-amberAccent border border-brand-amberAccent/25 font-bold px-2 py-0.5 rounded text-xs font-mono'
        : 'bg-slate-800 text-slate-400 border border-slate-700 font-bold px-2 py-0.5 rounded text-xs font-mono';
    const subUnitLabel =
      state.viewMode === 'pace'
        ? state.unit === 'metric' ? '/km' : '/mi'
        : state.unit === 'metric' ? 'km/h' : 'mph';

    zonesCardsHtml += `
      <div class="bg-slate-900/50 border border-slate-800/80 rounded-xl p-4 flex flex-col gap-2.5 hover:border-slate-700/40 transition">
        <div class="flex items-start justify-between">
          <div>
            <h4 class="text-xs font-black text-white tracking-wide" tabindex="0" data-tip="${zone.def.purpose}">${zone.def.name}</h4>
            <p class="text-xs text-slate-400 font-bold font-mono mt-0.5 uppercase">${Math.round(zone.def.pMin * 100)}% - ${Math.round(zone.def.pMax * 100)}% VO2Max</p>
          </div>
          <span class="${shiftBadgeClass}">${shiftStr}</span>
        </div>
        <div class="grid grid-cols-2 gap-3 py-1 bg-slate-950/40 rounded-lg px-3 border border-slate-900/60">
          <div>
            <span class="block text-xs text-slate-400 font-bold uppercase font-mono">Baseline</span>
            <div class="flex items-baseline gap-1 mt-0.5">
              <span class="text-sm font-extrabold font-mono text-slate-100">${baselineStr}</span>
              <span class="text-xs text-slate-400 font-bold font-mono">${subUnitLabel}</span>
            </div>
          </div>
          <div>
            <span class="block text-xs text-brand-amberAccent/75 font-bold uppercase font-mono">Adjusted</span>
            <div class="flex items-baseline gap-1 mt-0.5">
              <span class="text-sm font-extrabold font-mono text-brand-amberAccent">${adjStr}</span>
              <span class="text-xs text-brand-amberAccent/60 font-bold font-mono">${subUnitLabel}</span>
            </div>
          </div>
        </div>
      </div>
    `;
  });

  const tbody = document.getElementById('zones-table-body');
  const cards = document.getElementById('zones-cards-container');
  if (tbody) tbody.innerHTML = zonesHtml;
  if (cards) cards.innerHTML = zonesCardsHtml;

  // Populate Track Splits (including Repetition R-Pace) + highlight active workout zone
  const distFactor = state.splitDistance / 1000;
  const activeWorkoutCfg = TRAINING_TYPES.find(t => t.id === state.selectedWorkout);
  zones.forEach(zone => {
    setText(`split-base-${zone.def.id}`, durationToFormattedTime(zone.baseAvg * distFactor));
    setText(`split-adj-${zone.def.id}`, durationToFormattedTime(zone.adjAvg * distFactor));
    const card = document.getElementById(`split-card-${zone.def.id}`);
    if (card) {
      const isHighlight = activeWorkoutCfg?.zoneKey === zone.def.name;
      card.classList.toggle('ring-1', isHighlight);
      card.classList.toggle('ring-brand-accent/60', isHighlight);
    }
  });

  setText(
    'split-dist-display',
    state.splitDistance === 1609.34 ? '1 Mile' : `${state.splitDistance}m`
  );

  renderPaceShiftChart(zones, state.unit);

  return { weather, zones, vdot };
}
