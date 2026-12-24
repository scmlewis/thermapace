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
import { updateRadialElsGauge, updateTrackLapGraphic } from './graphics.js';

const RECOMMENDATIONS: Record<
  RecommendationLevel,
  { label: string; dotClass: string; textClass: string }
> = {
  recommended: {
    label: 'Recommended',
    dotClass: 'bg-emerald-400',
    textClass: 'text-emerald-400'
  },
  acceptable: {
    label: 'Acceptable',
    dotClass: 'bg-sky-400',
    textClass: 'text-sky-400'
  },
  modify: {
    label: 'Modify',
    dotClass: 'bg-amber-400',
    textClass: 'text-amber-400'
  },
  avoid: {
    label: 'Avoid Today',
    dotClass: 'bg-rose-400',
    textClass: 'text-rose-400'
  }
};

const ELS_TEXT_COLOR: Record<ELSColor, string> = {
  emerald: 'text-emerald-400',
  cyan: 'text-sky-400',
  amber: 'text-amber-400',
  orange: 'text-[#FF6B2C]',
  rose: 'text-rose-400'
};

const ELS_BAR_COLOR: Record<ELSColor, string> = {
  emerald: 'bg-emerald-500',
  cyan: 'bg-sky-400',
  amber: 'bg-amber-400',
  orange: 'bg-[#FF6B2C]',
  rose: 'bg-rose-500'
};

const ZONE_LANE_BADGE: Record<string, string> = {
  e: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/30',
  m: 'bg-teal-500/20 text-teal-300 border-teal-400/30',
  t: 'bg-amber-500/20 text-amber-300 border-amber-400/30',
  i: 'bg-rose-500/20 text-rose-300 border-rose-400/30',
  r: 'bg-purple-500/20 text-purple-300 border-purple-400/30'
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

let lastScenariosKey = '';
let lastScenariosGridEl: HTMLElement | null = null;
let lastForecastKey = '';
let lastForecastTimelineEl: HTMLElement | null = null;

export function renderScenariosCompare(
  scenarios: SavedScenario[],
  unit: AppState['unit'],
  onRemove: (id: string) => void
): void {
  const section = document.getElementById('scenarios-section');
  const grid = document.getElementById('scenarios-grid');
  const countBadge = document.getElementById('scenarios-count');
  if (!section || !grid) return;

  const key = `${unit}|${scenarios.map(s => s.id).join(',')}`;
  if (grid === lastScenariosGridEl && key === lastScenariosKey) return;
  lastScenariosGridEl = grid;
  lastScenariosKey = key;

  if (countBadge) countBadge.textContent = `${scenarios.length}/3`;

  if (scenarios.length === 0) {
    section.classList.add('hidden');
    grid.innerHTML = '';
    return;
  }

  section.classList.remove('hidden');
  const paceUnit = unit === 'metric' ? '/km' : '/mi';
  const frag = document.createDocumentFragment();
  grid.innerHTML = '';

  scenarios.forEach(sc => {
    const colorCls = ELS_TEXT_COLOR[sc.color as ELSColor] || 'text-slate-300';
    const tempText = formatTemperatureSingle(sc.temperatureC, unit, 0);
    const windText = formatWindSpeed(sc.windSpeedKmh, unit);

    const card = document.createElement('div');
    card.className = 'surface-inset p-4 flex flex-col gap-3 relative';

    const header = document.createElement('div');
    header.className = 'flex items-start justify-between gap-2';

    const meta = document.createElement('div');
    meta.className = 'min-w-0';

    const title = document.createElement('h4');
    title.className = 'text-xs font-semibold text-white truncate';
    title.title = sc.label;
    title.textContent = sc.label;

    const subtitle = document.createElement('p');
    subtitle.className = 'text-[11px] text-zinc-400 font-mono mt-0.5';
    subtitle.textContent = `${tempText} · ${sc.relativeHumidity}% RH · ${windText}`;

    meta.appendChild(title);
    meta.appendChild(subtitle);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.setAttribute('data-remove-scenario', sc.id);
    removeBtn.setAttribute('aria-label', `Remove scenario ${sc.label}`);
    removeBtn.className =
      'p-1 rounded text-zinc-500 hover:text-rose-400 hover:bg-white/[0.06] transition cursor-pointer shrink-0';
    const trashIcon = document.createElement('i');
    trashIcon.setAttribute('data-lucide', 'trash-2');
    trashIcon.className = 'w-3.5 h-3.5';
    removeBtn.appendChild(trashIcon);
    removeBtn.addEventListener('click', () => onRemove(sc.id));

    header.appendChild(meta);
    header.appendChild(removeBtn);

    const elsRow = document.createElement('div');
    elsRow.className = 'flex items-baseline justify-between border-y border-white/[0.06] py-2';

    const elsLeft = document.createElement('div');
    const elsLbl = document.createElement('span');
    elsLbl.className = 'text-[11px] text-zinc-500 block';
    elsLbl.textContent = 'ELS';
    const elsNum = document.createElement('span');
    elsNum.className = `text-lg font-semibold font-mono ${colorCls}`;
    elsNum.textContent = String(sc.els);
    const elsCat = document.createElement('span');
    elsCat.className = `text-[11px] font-medium ${colorCls} ml-1`;
    elsCat.textContent = sc.category;
    elsLeft.appendChild(elsLbl);
    elsLeft.appendChild(elsNum);
    elsLeft.appendChild(elsCat);

    const elsRight = document.createElement('div');
    elsRight.className = 'text-right';
    const penLbl = document.createElement('span');
    penLbl.className = 'text-[11px] text-zinc-500 block';
    penLbl.textContent = 'Penalty';
    const penVal = document.createElement('span');
    penVal.className = 'text-xs font-mono font-medium text-amber-400';
    penVal.textContent = `x${sc.m_pace.toFixed(3)}`;
    elsRight.appendChild(penLbl);
    elsRight.appendChild(penVal);

    elsRow.appendChild(elsLeft);
    elsRow.appendChild(elsRight);

    const metricsGrid = document.createElement('div');
    metricsGrid.className = 'grid grid-cols-2 gap-2 text-[11px] font-mono';

    const addMetric = (label: string, value: string, valueCls: string) => {
      const cell = document.createElement('div');
      const l = document.createElement('span');
      l.className = 'text-zinc-500 block font-sans';
      l.textContent = label;
      const v = document.createElement('span');
      v.className = valueCls;
      v.textContent = value;
      cell.appendChild(l);
      cell.appendChild(v);
      metricsGrid.appendChild(cell);
    };

    addMetric('5K adjusted', sc.equiv5kSec ? durationToFormattedTime(sc.equiv5kSec) : '--:--', 'text-white font-medium');
    addMetric('Marathon adjusted', sc.equivFullSec ? durationToFormattedTime(sc.equivFullSec) : '--:--', 'text-white font-medium');
    addMetric('Easy pace', sc.easyPaceSecKm ? `${formatPaceNoUnit(sc.easyPaceSecKm, unit)} ${paceUnit}` : '--:--', 'text-brand-accent font-medium');
    addMetric('Threshold', sc.thresholdPaceSecKm ? `${formatPaceNoUnit(sc.thresholdPaceSecKm, unit)} ${paceUnit}` : '--:--', 'text-amber-400 font-medium');

    card.appendChild(header);
    card.appendChild(elsRow);
    card.appendChild(metricsGrid);
    frag.appendChild(card);
  });

  grid.appendChild(frag);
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

  // Multiplier badge & persistent track-side telemetry strip
  setText('current-multiplier-badge', `x${m_pace.toFixed(3)} Penalty`);
  setText('telemetry-weather', `${formatTemperatureSingle(state.temperatureC, state.unit, 0)} · ${state.relativeHumidity}%`);
  setText('telemetry-penalty', `x${m_pace.toFixed(3)}`);
  const telEls = document.getElementById('telemetry-els');
  if (telEls) {
    telEls.textContent = `${els} · ${elsCategory}`;
    telEls.className = `${ELS_TEXT_COLOR[elsColor]} font-semibold`;
  }
  const telDot = document.getElementById('telemetry-dot');
  if (telDot) {
    telDot.className = `w-2 h-2 rounded-full ${ELS_BAR_COLOR[elsColor]} shrink-0`;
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

  // Advisory meter, 5-zone marker needle, and dynamic top thermal accent
  setText('advisory-penalty-pct', String(els));
  const progressBar = document.getElementById('advisory-progress-bar');
  const progressMarker = document.getElementById('advisory-progress-marker');
  const levelLabel = document.getElementById('advisory-level-label');
  const advisoryPanel = document.getElementById('advisory-panel');
  if (progressBar) {
    progressBar.style.width = `${els}%`;
  }
  if (progressMarker) {
    progressMarker.style.left = `${Math.max(1, Math.min(99, els))}%`;
  }
  updateRadialElsGauge(els, elsColor);
  if (advisoryPanel) {
    advisoryPanel.classList.remove(
      'thermal-top-emerald',
      'thermal-top-cyan',
      'thermal-top-amber',
      'thermal-top-orange',
      'thermal-top-rose'
    );
    advisoryPanel.classList.add(`thermal-top-${elsColor}`);
  }
  if (levelLabel) {
    levelLabel.textContent = elsCategory;
    levelLabel.className = `font-athletic text-lg font-bold uppercase tracking-wide ${ELS_TEXT_COLOR[elsColor]}`;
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

  let verdictText = 'Green light for full-effort training.';
  let pacingText =
    '<p class="text-zinc-100 font-medium">Hold targets exactly.</p><p class="text-zinc-400 text-xs mt-1">No compensation necessary.</p>';
  let hydrationText = isMetric
    ? '<p class="text-zinc-100 font-medium">Normal fluid intake.</p><p class="text-zinc-400 text-xs mt-1">300-500ml/hr, sodium after key efforts.</p>'
    : '<p class="text-zinc-100 font-medium">Normal fluid intake.</p><p class="text-zinc-400 text-xs mt-1">10-16 oz (300-500ml)/hr, sodium after key efforts.</p>';

  if (state.airQualityIndex != null && state.airQualityIndex > 200) {
    verdictText = `Air quality alert (AQI ${state.airQualityIndex}): move training indoors.`;
    pacingText = `<p class="text-rose-400 font-semibold">AIR QUALITY ALERT (AQI ${state.airQualityIndex}): Move indoors.</p><p class="text-zinc-400 text-xs mt-1">Avoid outdoor exertion regardless of temperature.</p>`;
  } else if (state.airQualityIndex != null && state.airQualityIndex > 150) {
    verdictText = `Unhealthy air (AQI ${state.airQualityIndex}): keep effort easy or run indoors.`;
    pacingText = `<p class="text-[#FF6B2C] font-semibold">UNHEALTHY AIR (AQI ${state.airQualityIndex}): Reduce intensity and duration.</p><p class="text-zinc-400 text-xs mt-1">Keep effort easy or move to a treadmill.</p>`;
  } else if (els > 20 && els <= 40) {
    verdictText = `Warm conditions: ease steady paces by ${shiftMin}-${shiftMax} ${shiftUnitAbbr}.`;
    pacingText = `<p class="text-zinc-100 font-medium">Slow steady-state by ${shiftMin}-${shiftMax} ${shiftUnitAbbr}.</p><p class="text-zinc-400 text-xs mt-1">Run by effort (RPE), not rigid pace targets.</p>`;
    hydrationText = isMetric
      ? '<p class="text-zinc-100 font-medium">500-750ml/hr with electrolytes.</p><p class="text-zinc-400 text-xs mt-1">Pre-hydrate, sodium mandatory.</p>'
      : '<p class="text-zinc-100 font-medium">16-24 oz (500-750ml)/hr with electrolytes.</p><p class="text-zinc-400 text-xs mt-1">Pre-hydrate, sodium mandatory.</p>';
  } else if (els > 40 && els <= 60) {
    verdictText = `Demanding heat: slow down ${shiftMin}-${shiftMax} ${shiftUnitAbbr} and run by effort.`;
    pacingText = `<p class="text-amber-400 font-semibold">HIGH STRAIN: de-escalate by ${shiftMin}-${shiftMax} ${shiftUnitAbbr}.</p><p class="text-zinc-400 text-xs mt-1">Split intervals into shorter segments. Run by RPE only.</p>`;
    hydrationText = isMetric
      ? '<p class="text-amber-400 font-semibold">750-1000ml/hr, 600-1000mg sodium.</p><p class="text-zinc-400 text-xs mt-1">Electrolyte replacement mandatory. Monitor weight loss.</p>'
      : '<p class="text-amber-400 font-semibold">24-34 oz (750-1000ml)/hr, 600-1000mg sodium.</p><p class="text-zinc-400 text-xs mt-1">Electrolyte replacement mandatory. Monitor weight loss.</p>';
  } else if (els > 60) {
    verdictText = 'High thermal danger: drop pace targets and cap at 45 min.';
    pacingText =
      '<p class="text-rose-400 font-semibold">DANGER: ignore paces entirely.</p><p class="text-zinc-400 text-xs mt-1">Move indoors or cap at 45 min. HR-only training.</p>';
    hydrationText =
      '<p class="text-rose-400 font-semibold">Ice-slurry pre-cooling, strict electrolytes.</p><p class="text-zinc-400 text-xs mt-1">Max sweat capacity reached. 45 min workout cap.</p>';
  }

  setText('coaching-verdict', verdictText);
  const pacingEl = document.getElementById('coaching-pacing');
  const hydrationEl = document.getElementById('coaching-hydration');
  if (pacingEl) pacingEl.innerHTML = pacingText;
  if (hydrationEl) hydrationEl.innerHTML = hydrationText;

  // Populate Selectable Workout Tiles (calm dark surface + semantic dot; only selected card gets Volt emphasis)
  const recsGrid = document.getElementById('recommendations-grid');
  if (recsGrid) {
    let recsHtml = '';
    TRAINING_TYPES.forEach(type => {
      const { level, aqiOverride } = getRecommendationDetail(
        els,
        type.id,
        state.heatTolerance,
        state.airQualityIndex
      );
      const conf = getConfidence(els, type.id);
      const recConfig = RECOMMENDATIONS[level];
      const isSelected = state.selectedWorkout === type.id;
      const tileClass = isSelected
        ? 'bg-[#1D2027] border-brand-accent/80 ring-1 ring-brand-accent/40'
        : 'bg-[#101215] border-white/[0.07] hover:border-white/[0.16] hover:bg-[#171A20]';

      recsHtml += `
        <button type="button" data-workout="${type.id}" aria-pressed="${isSelected}"
          class="btn-press min-h-[82px] flex flex-col items-start justify-between text-left p-3.5 rounded-xl border ${tileClass} transition cursor-pointer">
          <div class="flex items-center justify-between w-full gap-2">
            <span class="flex items-center gap-1.5 text-xs font-semibold ${recConfig.textClass}">
              <span class="w-2 h-2 rounded-full ${recConfig.dotClass} shrink-0" aria-hidden="true"></span>
              <span>${recConfig.label}</span>
            </span>
            <span class="text-[11px] font-mono text-zinc-500">${conf}%${aqiOverride ? ' · AQI' : ''}</span>
          </div>
          <div class="flex items-center gap-1.5 mt-2.5 text-white">
            <i data-lucide="${type.icon}" class="w-3.5 h-3.5 ${isSelected ? 'text-brand-accent' : 'text-zinc-400'} shrink-0" aria-hidden="true"></i>
            <span class="text-xs font-semibold">${type.name}</span>
          </div>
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
      <div class="flex items-center gap-2.5 text-sm text-zinc-200">
        <i data-lucide="${iconMap[a.type] || 'info'}" class="w-4 h-4 ${colorMap[a.type] || 'text-zinc-400'} shrink-0" aria-hidden="true"></i>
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
    lastForecastKey = '';
    lastForecastTimelineEl = forecastTimeline;
    return;
  }

  forecastSection.style.display = '';
  const currentHour = state.forecastCurrentHour ?? new Date().getHours();
  const times = state.forecast.time;
  const forecastKey = `${state.unit}|${currentHour}|${state.previewHourIndex ?? ''}|${times.length}|${times[0] ?? ''}|${times[times.length - 1] ?? ''}`;
  if (forecastTimeline === lastForecastTimelineEl && forecastKey === lastForecastKey) return;
  lastForecastTimelineEl = forecastTimeline;
  lastForecastKey = forecastKey;

  const summaries = buildForecastSummaries(state.forecast, currentHour);
  const best = findBestForecastHour(summaries, 5, 21);
  const frag = document.createDocumentFragment();

  forecastTimeline.innerHTML = '';
  summaries.forEach(s => {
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

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('data-forecast-idx', String(s.index));
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.setAttribute('aria-pressed', String(isSelected));
    btn.className = `min-h-[48px] flex flex-col items-center justify-end gap-1 ${opacity} ${ringCls} transition cursor-pointer bg-transparent border-none focus:outline-none focus:ring-2 focus:ring-brand-accent`;

    const barTrack = document.createElement('div');
    barTrack.className = 'w-full bg-white/[0.06] rounded-sm relative h-8 sm:h-11 overflow-hidden';
    const barFill = document.createElement('div');
    barFill.className = `${barColor} rounded-sm absolute bottom-0 w-full transition-all`;
    barFill.style.height = `${barHeight}%`;
    barTrack.appendChild(barFill);

    const hourLabel = document.createElement('span');
    hourLabel.className = `text-[10px] sm:text-xs font-mono font-bold ${isSelected ? 'text-white' : s.isNow ? 'text-brand-accent' : 'text-zinc-400'}`;
    hourLabel.textContent = `${s.hour}h`;

    btn.appendChild(barTrack);
    btn.appendChild(hourLabel);
    btn.addEventListener('click', () => onPreviewHour(s));
    frag.appendChild(btn);
  });
  forecastTimeline.appendChild(frag);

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
  setText('telemetry-vdot', '--');
  const runnerLevelEl = document.getElementById('runner-level');
  if (runnerLevelEl) {
    runnerLevelEl.textContent = 'Input needed';
    runnerLevelEl.className =
      'inline-block px-2 py-0.5 bg-white/[0.05] text-zinc-300 text-xs font-medium rounded-md border border-white/[0.08]';
  }
  setText(
    'vdot-description',
    'Enter a recent race distance and finish time above to compute your VDOT and adjusted training paces.'
  );
  const tbody = document.getElementById('zones-table-body');
  if (tbody) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="px-6 py-10 text-center text-zinc-500">
          Provide performance inputs on Race Setup to generate VDOT training zones.
        </td>
      </tr>
    `;
  }
  const cards = document.getElementById('zones-cards-container');
  if (cards) {
    cards.innerHTML = `
      <div class="p-6 text-center text-zinc-500 text-xs">
        Provide performance inputs on Race Setup to generate VDOT training zones.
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
  animateCountUp(document.getElementById('vdot-score'), vdot, 220, vdot % 1 === 0 ? 0 : 1);
  setText('telemetry-vdot', vdot.toFixed(1));
  const level = getRunnerLevel(vdot);
  const runnerLevelEl = document.getElementById('runner-level');
  if (runnerLevelEl) {
    runnerLevelEl.textContent = level.name;
    if (vdot < 45) {
      runnerLevelEl.className =
        'inline-block px-2 py-0.5 bg-white/[0.06] text-zinc-200 text-xs font-medium rounded-md border border-white/[0.1]';
    } else if (vdot < 55) {
      runnerLevelEl.className =
        'inline-block px-2 py-0.5 bg-indigo-500/12 text-indigo-300 text-xs font-medium rounded-md border border-indigo-500/25';
    } else if (vdot < 65) {
      runnerLevelEl.className =
        'inline-block px-2 py-0.5 bg-brand-accent/12 text-brand-accent text-xs font-medium rounded-md border border-brand-accent/25';
    } else {
      runnerLevelEl.className =
        'inline-block px-2 py-0.5 bg-rose-500/12 text-rose-300 text-xs font-medium rounded-md border border-rose-500/25';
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

    const laneBadgeCls = ZONE_LANE_BADGE[zone.def.id] || 'bg-white/10 text-white border-white/20';
    const rowShiftCls =
      m_pace > 1.0
        ? 'bg-[#FF6B2C]/15 text-[#FF8C5A] border border-[#FF6B2C]/30'
        : 'text-zinc-500';
    zonesHtml += `
      <tr class="hover:bg-white/[0.03] transition duration-100">
        <td class="px-5 py-4">
          <div class="flex items-center gap-2.5">
            <span class="font-athletic font-bold text-xs w-6 h-6 rounded-md border flex items-center justify-center shrink-0 uppercase ${laneBadgeCls}">${zone.def.id}</span>
            <span class="font-medium text-white text-sm" tabindex="0" data-tip="${zone.def.purpose}">${zone.def.name}</span>
          </div>
        </td>
        <td class="px-3 py-4 text-center font-mono text-xs text-zinc-500">${Math.round(zone.def.pMin * 100)}–${Math.round(zone.def.pMax * 100)}%</td>
        <td class="px-4 py-4 text-right font-mono text-xs text-zinc-400">${baselineStr}</td>
        <td class="px-4 py-4 text-right font-mono text-base font-semibold text-[#FF6B2C]">${adjStr}</td>
        <td class="px-5 py-4 text-right">
          <span class="inline-block px-2 py-0.5 rounded font-mono text-xs ${rowShiftCls}">
            ${shiftStr}
          </span>
        </td>
      </tr>
    `;

    const shiftBadgeClass =
      m_pace > 1.0
        ? 'bg-[#FF6B2C]/15 text-[#FF8C5A] border border-[#FF6B2C]/30 font-medium px-2 py-0.5 rounded text-xs font-mono'
        : 'text-zinc-500 text-xs font-mono';
    const subUnitLabel =
      state.viewMode === 'pace'
        ? state.unit === 'metric' ? '/km' : '/mi'
        : state.unit === 'metric' ? 'km/h' : 'mph';

    zonesCardsHtml += `
      <div class="p-4 flex flex-col gap-3">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2.5">
            <span class="font-athletic font-bold text-xs w-6 h-6 rounded-md border flex items-center justify-center shrink-0 uppercase ${laneBadgeCls}">${zone.def.id}</span>
            <div>
              <h4 class="text-sm font-semibold text-white" tabindex="0" data-tip="${zone.def.purpose}">${zone.def.name}</h4>
              <p class="text-[11px] text-zinc-500 font-mono mt-0.5">${Math.round(zone.def.pMin * 100)}–${Math.round(zone.def.pMax * 100)}% VO2Max</p>
            </div>
          </div>
          <span class="${shiftBadgeClass}">${shiftStr}</span>
        </div>
        <div class="grid grid-cols-2 gap-3 font-mono pl-8 items-baseline">
          <div>
            <span class="block text-[11px] text-zinc-500 font-sans">Baseline</span>
            <span class="text-xs text-zinc-400">${baselineStr} <span class="text-[10px] text-zinc-500">${subUnitLabel}</span></span>
          </div>
          <div>
            <span class="block text-[11px] text-[#FF8C5A] font-sans">Adjusted target</span>
            <span class="text-base font-semibold text-[#FF6B2C]">${adjStr} <span class="text-[11px] text-[#FF8C5A]">${subUnitLabel}</span></span>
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
  updateTrackLapGraphic(state.splitDistance);

  if (state.activeTab === 'paces') {
    renderPaceShiftChart(zones, state.unit);
  }

  return { weather, zones, vdot };
}
