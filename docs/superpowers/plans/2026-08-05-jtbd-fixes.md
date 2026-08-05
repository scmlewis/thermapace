# JTBD Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Fix the three highest-severity JTBD gaps: weather-first advice without a race time, a working PWA, and distance-aware heat degradation for predicted race times.

**Architecture:** Single-file vanilla JS app (`index.html`) plus a tested engine module (`src/engine.js`) and PWA assets in `public/`. The core change is splitting `recalculate()` into a weather/advice phase that always renders and a performance phase gated on a valid race time. Race-time adjustment gains a new exported, tested `getDistancePaceMultiplier()`.

**Tech Stack:** Vanilla JS, Tailwind CSS 4, Vitest, PowerShell (one-off icon generation)

## Global Constraints

- All app changes in `C:\Github\(Web app)\thermapace\index.html` unless noted.
- New engine math must be added to `src/engine.js` AND mirrored in `index.html` (existing duplication pattern — `index.html:1272` comment "keep both in sync"). The mirror is what the browser runs; `engine.js` is what tests import.
- Preserve existing Tailwind class conventions and the brand color scheme (`brand-accent` cyan #06B6D4, `brand-amberAccent` orange, slate-400 labels, `bg-brand-dark` #0A0E1A).
- No changes to ELS formula, `TRAINING_TYPES`, `getRecommendation`, or `getConfidence`.
- The two pre-existing cosmetic bugs are intentionally OUT OF SCOPE: `"your your workout"` action text (`index.html:2183`) and the always-"Ideal" forecast best-time category (`index.html:2275`). Do not "fix" them while editing nearby code.
- Existing 48 Vitest tests must remain green.
- PWA base path is `/thermapace/` (vite.config.ts:7); dev/preview serve under that base.

---

## File Map

| File | Responsibility | Change |
|------|----------------|--------|
| `src/engine.js` | Core engine, tested | Add `getDistancePaceMultiplier` export |
| `tests/distance-multiplier.test.js` | New unit tests | New file |
| `index.html` | App UI + logic | Mirror multiplier; refactor `recalculate()`; nudge banner; smart landing |
| `public/icon-192.png` | PWA icon | New binary |
| `public/icon-512.png` | PWA icon | New binary |
| `public/manifest.json` | PWA manifest | Point icons at local files |
| `public/sw.js` | Service worker | Precache `offline.html` |

---

### Task 1: `getDistancePaceMultiplier` in engine.js (TDD)

**Files:**
- Modify: `src/engine.js` (append export at end of file, after `getConfidence`, line 113)
- Create: `tests/distance-multiplier.test.js`

**Interfaces:**
- Produces: `getDistancePaceMultiplier(m_pace, distanceMeters) → number` (4-decimal multiplier). Anchors: 5000m→0.50, 10000m→0.70, 21097.5m→0.90, 42195m→1.15, linear interpolation between, clamped at ends. Returns `1 + (m_pace − 1) × weight`.

- [x] **Step 1: Write the failing test**

Create `tests/distance-multiplier.test.js`:

```js
import { describe, it, expect } from 'vitest';
import { getDistancePaceMultiplier } from '../src/engine.js';

describe('getDistancePaceMultiplier', () => {
  const m = 1.2;

  it('applies the smallest penalty to a 5K', () => {
    expect(getDistancePaceMultiplier(m, 5000)).toBe(1.10);
  });

  it('applies an intermediate penalty to a 10K', () => {
    expect(getDistancePaceMultiplier(m, 10000)).toBe(1.14);
  });

  it('applies a larger penalty to a half marathon', () => {
    expect(getDistancePaceMultiplier(m, 21097.5)).toBe(1.18);
  });

  it('applies the largest penalty to a full marathon', () => {
    expect(getDistancePaceMultiplier(m, 42195)).toBe(1.23);
  });

  it('penalty increases monotonically with distance', () => {
    const penalties = [5000, 10000, 21097.5, 42195].map(d => getDistancePaceMultiplier(m, d) - 1);
    for (let i = 1; i < penalties.length; i++) {
      expect(penalties[i]).toBeGreaterThan(penalties[i - 1]);
    }
  });

  it('5K penalty is roughly half the full marathon penalty', () => {
    const p5k = getDistancePaceMultiplier(m, 5000) - 1;
    const pFull = getDistancePaceMultiplier(m, 42195) - 1;
    expect(p5k).toBeGreaterThan(pFull * 0.4);
    expect(p5k).toBeLessThan(pFull * 0.6);
  });

  it('interpolates linearly between anchors', () => {
    expect(getDistancePaceMultiplier(m, 15000)).toBe(1.158);
  });

  it('clamps below 5K to the 5K weight', () => {
    expect(getDistancePaceMultiplier(m, 3000)).toBe(1.10);
  });

  it('clamps above the marathon to the marathon weight', () => {
    expect(getDistancePaceMultiplier(m, 50000)).toBe(1.23);
  });

  it('returns 1.0 for every distance when m_pace is 1.0', () => {
    expect(getDistancePaceMultiplier(1.0, 5000)).toBe(1.0);
    expect(getDistancePaceMultiplier(1.0, 42195)).toBe(1.0);
  });
});
```

- [x] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/distance-multiplier.test.js`
Expected: FAIL with `[Error] "getDistancePaceMultiplier is not a function"` (export missing).

- [x] **Step 3: Write minimal implementation**

Append to the end of `src/engine.js`:

```js
// Distance-aware thermal degradation for RACE TIME predictions.
// Longer events spend more time in the heat, so they degrade more.
// Returns a pace multiplier: 1 + (m_pace - 1) * weight, rounded to 4 decimals.
// Anchors interpolate linearly; values clamp at both ends.
export function getDistancePaceMultiplier(m_pace, distanceMeters) {
  const anchors = [
    { d: 5000, w: 0.5 },
    { d: 10000, w: 0.7 },
    { d: 21097.5, w: 0.9 },
    { d: 42195, w: 1.15 }
  ];
  let weight;
  if (distanceMeters <= anchors[0].d) {
    weight = anchors[0].w;
  } else if (distanceMeters >= anchors[anchors.length - 1].d) {
    weight = anchors[anchors.length - 1].w;
  } else {
    for (let i = 1; i < anchors.length; i++) {
      const a = anchors[i - 1];
      const b = anchors[i];
      if (distanceMeters <= b.d) {
        const t = (distanceMeters - a.d) / (b.d - a.d);
        weight = a.w + t * (b.w - a.w);
        break;
      }
    }
  }
  return Math.round((1 + (m_pace - 1) * weight) * 10000) / 10000;
}
```

- [x] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/distance-multiplier.test.js`
Expected: 10/10 PASS.

- [x] **Step 5: Run full suite**

Run: `npm run test`
Expected: 58 tests pass (48 existing + 10 new).

- [x] **Step 6: Commit**

```bash
git add src/engine.js tests/distance-multiplier.test.js
git commit -m "feat(engine): add distance-aware race-time multiplier with tests"
```

---

### Task 2: Mirror `getDistancePaceMultiplier` into index.html

**Files:**
- Modify: `index.html` — insert the mirrored function immediately after `getConfidence` (after line 1436)

**Interfaces:**
- Consumes: nothing from this plan (mirrors Task 1's engine function)
- Produces: `getDistancePaceMultiplier(m_pace, distanceMeters)` available in the inline script scope for Task 4

- [x] **Step 1: Insert the mirrored function**

After the `getConfidence` function (line 1436), insert:

```js
      // ── Duplicated in src/engine.js for testing ── keep both in sync ──
      function getDistancePaceMultiplier(m_pace, distanceMeters) {
        const anchors = [
          { d: 5000, w: 0.5 },
          { d: 10000, w: 0.7 },
          { d: 21097.5, w: 0.9 },
          { d: 42195, w: 1.15 }
        ];
        let weight;
        if (distanceMeters <= anchors[0].d) {
          weight = anchors[0].w;
        } else if (distanceMeters >= anchors[anchors.length - 1].d) {
          weight = anchors[anchors.length - 1].w;
        } else {
          for (let i = 1; i < anchors.length; i++) {
            const a = anchors[i - 1];
            const b = anchors[i];
            if (distanceMeters <= b.d) {
              const t = (distanceMeters - a.d) / (b.d - a.d);
              weight = a.w + t * (b.w - a.w);
              break;
            }
          }
        }
        return Math.round((1 + (m_pace - 1) * weight) * 10000) / 10000;
      }
```

- [x] **Step 2: Verify syntax**

Run: `npm run build`
Expected: build succeeds (no JS parse errors).

- [x] **Step 3: Run tests**

Run: `npm run test`
Expected: 58 tests pass.

- [x] **Step 4: Commit**

```bash
git add index.html
git commit -m "feat(ui): mirror distance-aware race-time multiplier into app"
```

---

### Task 3: PWA icon + offline precache fix

**Files:**
- Create: `public/icon-192.png`
- Create: `public/icon-512.png`
- Modify: `public/manifest.json:15-34`
- Modify: `public/sw.js:2-7`

**Interfaces:**
- Produces: local PNGs at the exact paths `sw.js` precaches (`/thermapace/icon-192.png`, `/thermapace/icon-512.png`); `offline.html` added to precache so the offline fallback works.

- [x] **Step 1: Generate local icons**

Run this PowerShell (throwaway script — only the PNGs are committed; generate from repo root):

```powershell
Add-Type -AssemblyName System.Drawing

function New-ThermaPaceIcon {
  param([int]$Size, [string]$Path)
  $bmp = New-Object System.Drawing.Bitmap($Size, $Size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $g.Clear([System.Drawing.Color]::FromArgb(10, 14, 26))
  $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(6, 182, 212))
  $g.FillEllipse($brush, ($Size * 0.22), ($Size * 0.22), ($Size * 0.56), ($Size * 0.56))
  $font = New-Object System.Drawing.Font('Arial', [float]($Size * 0.24), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $textBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = [System.Drawing.StringAlignment]::Center
  $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
  $rect = New-Object System.Drawing.RectangleF(0, 0, $Size, $Size)
  $g.DrawString('TP', $font, $textBrush, $rect, $sf)
  $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $brush.Dispose(); $textBrush.Dispose(); $font.Dispose(); $sf.Dispose(); $bmp.Dispose()
}

New-ThermaPaceIcon -Size 192 -Path "public\icon-192.png"
New-ThermaPaceIcon -Size 512 -Path "public\icon-512.png"
Get-ChildItem "public\icon-*.png" | Select-Object Name, Length
```

Expected: two files, `icon-192.png` and `icon-512.png`, both non-zero length.

- [x] **Step 2: Point manifest icons at local files**

In `public/manifest.json`, replace the entire `icons` array (lines 15-34) with:

```json
  "icons": [
    {
      "src": "/thermapace/icon-512.png",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "any maskable"
    },
    {
      "src": "/thermapace/icon-192.png",
      "sizes": "192x192",
      "type": "image/png",
      "purpose": "any maskable"
    }
  ],
```

- [x] **Step 3: Precache the offline fallback**

In `public/sw.js`, replace the `STATIC_ASSETS` array (lines 2-7) with:

```js
const STATIC_ASSETS = [
  '/thermapace/',
  '/thermapace/index.html',
  '/thermapace/offline.html',
  '/thermapace/icon-192.png',
  '/thermapace/icon-512.png'
];
```

- [x] **Step 4: Build and verify assets in dist**

Run: `npm run build`
Expected: `dist/` contains `icon-192.png`, `icon-512.png`, `offline.html`, `sw.js`, `manifest.json`.

- [x] **Step 5: Verify service worker installs**

Run: `npm run preview` and open `http://localhost:4173/thermapace/` (Vite preview default port; check the terminal output for the actual URL).
In DevTools → Application → Service Workers: the worker must register WITHOUT a red/errored status. Then DevTools → Network → set Offline, reload → the `offline.html` page renders.
If preview is on a different port, use the URL printed by the command.

- [x] **Step 6: Stop the preview server** (Ctrl+C) and commit

```bash
git add public/icon-192.png public/icon-512.png public/manifest.json public/sw.js
git commit -m "fix(pwa): add local icons and precache offline.html so SW installs"
```

---

### Task 4: Two-phase `recalculate()` + placeholders + nudge banner

**Files:**
- Modify: `index.html` — nudge banner HTML (insert after line 698)
- Modify: `index.html` — add `renderWeatherAndAdvice()` and `resetPerformanceOutputs()` (insert before line 1750, i.e. before `// Main Calculation & DOM Updater`)
- Modify: `index.html` — restructure `recalculate()` (lines 1770-1779 guard, delete 1818-1892, delete 2095-2280, wire 1907-1910)

**Interfaces:**
- Consumes: `getDistancePaceMultiplier` (Task 2); existing `calculateEnvironmentalLoad`, `TRAINING_TYPES`, `getRecommendation`, `getConfidence`, `generateActions`, `animateCountUp`, `renderD3PaceShiftChart`, `scheduleSaveState`, `prefersReducedMotion`
- Produces:
  - `renderWeatherAndAdvice(weather, t_dp, m_pace, els, elsCategory, elsColor, tempC, rh, hasPerformance)` — renders all ELS/advice readouts; toggles `#no-performance-nudge`
  - `resetPerformanceOutputs()` — resets VDOT-dependent outputs to placeholders
  - New `recalculate()` that always runs Phase 1 and gates Phase 2 on a valid race time

- [x] **Step 1: Add the nudge banner HTML**

In the Coach tab, immediately after the opening `<div id="tab-content-insights" ...>` (line 698, before the `<!-- FULL WIDTH: Dynamic Coaching Advisory ... -->` comment at line 700), insert:

```html
      <!-- Weather-first guidance nudge (only shown when no race time entered) -->
      <div id="no-performance-nudge" class="hidden">
        <div class="flex items-center justify-between gap-3 bg-brand-amberAccent/10 border border-brand-amberAccent/25 rounded-xl px-4 py-3">
          <p class="text-xs text-slate-300 font-medium">No race time entered — showing weather-only guidance. Add a performance on Race Setup to unlock personalized paces.</p>
          <button type="button" id="no-performance-nudge-btn" class="btn-press shrink-0 px-3 py-2 bg-brand-amberAccent/20 hover:bg-brand-amberAccent/30 text-brand-amberAccent border border-brand-amberAccent/30 rounded-lg text-[11px] font-black transition cursor-pointer">Go to Setup</button>
        </div>
      </div>
```

- [x] **Step 2: Add the two helper functions**

Immediately before the `// Main Calculation & DOM Updater` comment (line 1749, i.e. before `function recalculate() {` at line 1750), insert:

```js
      // Phase 1 — weather & advice rendering. Runs on every recalc, even without a
      // race time, because every Coach-tab readout depends only on ELS + heat tolerance.
      function renderWeatherAndAdvice(weather, t_dp, m_pace, els, elsCategory, elsColor, tempC, rh, hasPerformance) {
        // Dew Point display with animation
        const dewEl = document.getElementById('dew-point-val');
        const dewTarget = t_dp;
        const dewDuration = 200;
        const dewStartTime = performance.now();
        function updateDew(now) {
          const elapsed = now - dewStartTime;
          const progress = Math.min(elapsed / dewDuration, 1);
          const eased = 1 - Math.pow(1 - progress, 3);
          const current = dewTarget * eased;
          dewEl.textContent = `${current.toFixed(1)}°C / ${(current * 1.8 + 32).toFixed(1)}°F`;
          if (progress < 1) requestAnimationFrame(updateDew);
        }
        if (prefersReducedMotion.matches) {
          dewEl.textContent = `${dewTarget.toFixed(1)}°C / ${(dewTarget * 1.8 + 32).toFixed(1)}°F`;
        } else {
          requestAnimationFrame(updateDew);
        }

        // Multiplier badge
        document.getElementById('current-multiplier-badge').textContent = `x${m_pace.toFixed(3)} Penalty`;
        const badgeEl = document.getElementById('current-multiplier-badge');
        badgeEl.classList.remove('pulse-glow');
        void badgeEl.offsetWidth;
        badgeEl.classList.add('pulse-glow');

        // Dew Point Category Label
        const dewLabelEl = document.getElementById('dew-point-label');
        if (t_dp < 10) {
          dewLabelEl.textContent = "Very comfortable / Dry";
          dewLabelEl.className = "block text-[10px] font-bold text-emerald-400";
        } else if (t_dp < 15) {
          dewLabelEl.textContent = "Comfortable baseline";
          dewLabelEl.className = "block text-[10px] font-bold text-brand-accent";
        } else if (t_dp < 18) {
          dewLabelEl.textContent = "Humid / Sticky air";
          dewLabelEl.className = "block text-[10px] font-bold text-amber-400";
        } else if (t_dp < 21) {
          dewLabelEl.textContent = "Very Sticky / Oppressive";
          dewLabelEl.className = "block text-[10px] font-bold text-orange-400";
        } else {
          dewLabelEl.textContent = "Extreme humidity / Severe strain";
          dewLabelEl.className = "block text-[10px] font-bold text-rose-400";
        }

        // Environmental Load Score display
        const elsLabelEl = document.getElementById('wiv-label');
        const metricTitleIndicator = document.getElementById('metric-title-indicator');
        if (metricTitleIndicator) metricTitleIndicator.textContent = "Environmental Load";
        animateCountUp(document.getElementById('wiv-val'), els, 200, 0);

        const colorMap = { emerald: 'text-emerald-400', cyan: 'text-brand-accent', amber: 'text-amber-400', orange: 'text-orange-400', rose: 'text-rose-400' };
        elsLabelEl.textContent = elsCategory;
        elsLabelEl.className = `block text-[10px] font-bold ${colorMap[elsColor] || 'text-slate-400'}`;

        // ELS breakdown display
        const breakdownEl = document.getElementById('els-breakdown');
        if (breakdownEl) {
          const windSign = weather.wind > 0 ? '-' : '';
          breakdownEl.innerHTML = `
            <span class="text-orange-400">Heat +${weather.heat}</span>
            <span class="text-amber-400">Humidity +${weather.humidity}</span>
            <span class="text-cyan-400">Wind ${windSign}${weather.wind}</span>
            <span class="text-yellow-400">Solar +${weather.solar}</span>
          `;
        }

        // Advisory meter
        document.getElementById('advisory-penalty-pct').textContent = els;
        const progressBar = document.getElementById('advisory-progress-bar');
        const levelLabel = document.getElementById('advisory-level-label');
        progressBar.style.width = `${els}%`;
        const barColors = { emerald: 'bg-emerald-400', cyan: 'bg-brand-accent', amber: 'bg-amber-400', orange: 'bg-orange-400', rose: 'bg-rose-500' };
        const barColor = barColors[elsColor] || 'bg-brand-accent';
        progressBar.className = `${barColor} h-full rounded-full transition-all duration-300`;
        const labelColorMap = { emerald: 'text-emerald-400', cyan: 'text-brand-accent', amber: 'text-amber-400', orange: 'text-orange-400', rose: 'text-rose-400' };
        levelLabel.textContent = elsCategory;
        levelLabel.className = `block text-xs font-black ${labelColorMap[elsColor] || 'text-brand-accent'} mt-1 uppercase tracking-wide`;

        // Coaching texts generator based on exact environment index
        const isMetric = state.unit === 'metric';
        const conversion = isMetric ? 1.0 : 1.609344;
        const shiftUnit = isMetric ? 'kilometer' : 'mile';
        const shiftUnitAbbr = isMetric ? 'sec/km' : 'sec/mi';
        const shiftMin = Math.round((m_pace - 1) * 300 * conversion);
        const shiftMax = Math.round((m_pace - 1) * 340 * conversion);
        const tempString = isMetric ? `${t_dp.toFixed(0)}°C` : `${(t_dp * 1.8 + 32).toFixed(0)}°F`;

        // Update the D3 chart description text dynamically
        const chartDescEl = document.getElementById('chart-description-text');
        if (chartDescEl) {
          chartDescEl.textContent = isMetric
            ? "Shows how many seconds per kilometer the heat adds to each training pace. Slower paces accumulate a larger time penalty because they spend more time in the heat per kilometer."
            : "Shows how many seconds per mile the heat adds to each training pace. Slower paces accumulate a larger time penalty because they spend more time in the heat per mile.";
        }

        let pacingText = "Hold targets exactly. Your metabolic cost matches baseline standard. Pace, heart rate, and perceived exertion will align perfectly.";
        let hydrationText = isMetric
          ? "Drink according to thirsty feelings. Focus on 300-500ml hydration per hour if sweat is normal. Focus on sodium replacement after key efforts."
          : "Drink according to thirsty feelings. Focus on 10-16 oz (300-500ml) hydration per hour if sweat is normal. Focus on sodium replacement after key efforts.";

        if (els > 20 && els <= 40) {
          pacingText = `The weather adds a modest metabolic toll. Slow your steady-state runs by roughly ${shiftMin} to ${shiftMax} seconds per ${shiftUnit}. Avoid chasing baseline threshold paces. Run by Relative Effort (RPE).`;
          hydrationText = isMetric
            ? `Increased sweat rates will trigger. Ensure electrolyte pre-hydration. Drink 500-750ml of water/electrolytes for each hour of running. Sweat evaporation rate is decent.`
            : `Increased sweat rates will trigger. Ensure electrolyte pre-hydration. Drink 16-24 oz (500-750ml) of water/electrolytes for each hour of running. Sweat evaporation rate is decent.`;
        } else if (els > 40 && els <= 60) {
          pacingText = `HIGH STRAIN: Sweat is struggling to evaporate due to dew points near ${tempString}. Your heart rate will experience significant Cardiac Drift, rising continuously. De-escalate targets by ${shiftMin} to ${shiftMax} ${shiftUnitAbbr}. Split intervals into shorter segments with longer recoveries.`;
          hydrationText = isMetric
            ? `Sweat rates are heavy but cooling is inefficient. Electrolyte replacement is MANDATORY. Aim for 750-1000ml fluid/hr with 600-1000mg sodium. Monitor weight loss after runs.`
            : `Sweat rates are heavy but cooling is inefficient. Electrolyte replacement is MANDATORY. Aim for 24-34 oz (750-1000ml) fluid/hr with 600-1000mg sodium. Monitor weight loss after runs.`;
        } else if (els > 60) {
          pacingText = `CRITICAL DANGER: Atmospheric cooling capability is nearly locked. Running baseline paces risks rapid heatstroke. Cut long distance efforts completely or move indoors. If training, slow down pace by at least ${shiftMin} ${shiftUnitAbbr} and ignore paces altogether. Focus strictly on maintaining a low, safe Heart Rate.`;
          hydrationText = isMetric
            ? `Sweat will drip off without cooling you. Maximum sweating capacity limit reached. Drink ice-slurry drinks before training to cool core temp. Strict electrolyte intake is critical. Cap workouts at 45 minutes max.`
            : `Sweat will drip off without cooling you. Maximum sweating capacity limit reached. Drink ice-slurry drinks before training to cool core temp. Strict electrolyte intake is critical. Cap workouts at 45 minutes max.`;
        }

        document.getElementById('coaching-pacing').textContent = pacingText;
        document.getElementById('coaching-hydration').textContent = hydrationText;

        // Populate Recommendations Grid
        const recsGrid = document.getElementById('recommendations-grid');
        if (recsGrid) {
          let recsHtml = '';
          TRAINING_TYPES.forEach(type => {
            const rec = getRecommendation(els, type.id);
            const conf = getConfidence(els, type.id);
            const recConfig = RECOMMENDATIONS[rec];
            recsHtml += `
              <div class="flex flex-col items-center text-center p-3 rounded-xl border ${recConfig.bgClass} transition-all duration-200">
                <i data-lucide="${type.icon}" class="w-5 h-5 mb-1.5 opacity-80"></i>
                <span class="text-[11px] font-black uppercase tracking-wide">${type.name}</span>
                <span class="text-[10px] font-bold mt-1">${recConfig.label}</span>
                <span class="text-[10px] font-mono mt-0.5 opacity-70">${conf}%</span>
              </div>
            `;
          });
          recsGrid.innerHTML = recsHtml;
          lucide.createIcons({ nodes: recsGrid.querySelectorAll('[data-lucide]') });
        }

        // Populate Action Cards
        const primaryRec = getRecommendation(els, 'easy');
        const actions = generateActions(els, m_pace, 'your workout', primaryRec);
        const actionsContainer = document.getElementById('actions-container');
        const actionsList = document.getElementById('actions-list');
        if (actionsContainer && actionsList && actions.length > 0) {
          actionsContainer.style.display = '';
          const iconMap = { pace: 'gauge', swap: 'refresh-cw', hydration: 'droplets', timing: 'clock', duration: 'timer' };
          const colorMap = { pace: 'text-amber-400', swap: 'text-rose-400', hydration: 'text-cyan-400', timing: 'text-emerald-400', duration: 'text-orange-400' };
          actionsList.innerHTML = actions.map(a => `
            <div class="flex items-center gap-2 text-xs text-slate-300 font-medium">
              <i data-lucide="${iconMap[a.type] || 'info'}" class="w-3.5 h-3.5 ${colorMap[a.type] || 'text-slate-400'} shrink-0"></i>
              <span>${a.text}</span>
            </div>
          `).join('');
          lucide.createIcons({ nodes: actionsList.querySelectorAll('[data-lucide]') });
        } else if (actionsContainer) {
          actionsContainer.style.display = 'none';
        }

        // Populate Progressive Disclosure "Why?" section
        const setIf = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
        setIf('why-heat', `+${weather.heat}`);
        setIf('why-humidity', `+${weather.humidity}`);
        setIf('why-wind', `-${weather.wind}`);
        setIf('why-solar', `+${weather.solar}`);
        setIf('why-els', els);
        const isM = state.unit === 'metric';
        setIf('why-temp', isM ? `${tempC}°C` : `${(tempC * 1.8 + 32).toFixed(0)}°F`);
        setIf('why-rh', `${rh}%`);
        setIf('why-dp', isM ? `${t_dp.toFixed(1)}°C` : `${(t_dp * 1.8 + 32).toFixed(1)}°F`);
        setIf('why-wind-val', `${state.windSpeedKmh} km/h`);
        setIf('why-cloud', `${state.cloudCover}%`);
        setIf('why-mpace', `x${m_pace.toFixed(3)}`);

        // Populate Forecast Timeline
        const forecastSection = document.getElementById('forecast-section');
        const forecastTimeline = document.getElementById('forecast-timeline');
        const bestTimeText = document.getElementById('best-time-text');
        if (state.forecast && forecastTimeline && forecastSection) {
          forecastSection.style.display = '';
          const hours = state.forecast.time || [];
          const temps = state.forecast.temperature_2m || [];
          const rhs = state.forecast.relative_humidity_2m || [];
          const winds = state.forecast.wind_speed_10m || [];
          const clouds = state.forecast.cloud_cover || [];

          const now = new Date();
          const currentHour = now.getHours();

          let bestHour = 0;
          let bestELS = 100;
          let timelineHtml = '';

          for (let i = 0; i < Math.min(hours.length, 24); i++) {
            const h = new Date(hours[i]).getHours();
            const hrTemp = Math.round(temps[i] || 0);
            const hrRh = Math.max(10, Math.min(100, Math.round(rhs[i] || 50)));
            const hrWind = Math.max(0, Math.round(winds[i] || 0));
            const hrCloud = Math.max(0, Math.min(100, Math.round(clouds[i] != null ? clouds[i] : 50)));
            const hrWeather = calculateEnvironmentalLoad(hrTemp, hrRh, hrWind, hrCloud);
            const isPast = h < currentHour;
            const isNow = h === currentHour;

            if (!isPast && hrWeather.els < bestELS) {
              bestELS = hrWeather.els;
              bestHour = h;
            }

            const colorMap = { emerald: 'bg-emerald-500', cyan: 'bg-cyan-500', amber: 'bg-amber-500', orange: 'bg-orange-500', rose: 'bg-rose-500' };
            const barColor = colorMap[hrWeather.color] || 'bg-slate-500';
            const opacity = isPast ? 'opacity-30' : isNow ? 'ring-1 ring-brand-accent' : '';
            const barHeight = Math.max(4, hrWeather.els);

            timelineHtml += `
              <div class="flex flex-col items-center gap-1 ${opacity}" title="${h}:00 — ELS ${hrWeather.els} (${hrWeather.category})">
                <div class="w-full bg-slate-900 rounded-sm relative" style="height: 40px;">
                  <div class="${barColor} rounded-sm absolute bottom-0 w-full transition-all" style="height: ${barHeight}%;"></div>
                </div>
                <span class="text-[8px] font-mono font-bold ${isNow ? 'text-brand-accent' : 'text-slate-500'}">${h}h</span>
              </div>
            `;
          }
          forecastTimeline.innerHTML = timelineHtml;

          const bestFormatted = bestHour.toString().padStart(2, '0') + ':00';
          if (bestELS <= 20) {
            bestTimeText.textContent = `Best time to run: ${bestFormatted} (ELS ${bestELS} — Ideal)`;
            bestTimeText.className = 'text-[11px] font-bold text-emerald-400';
          } else if (bestELS <= 40) {
            bestTimeText.textContent = `Best time to run: ${bestFormatted} (ELS ${bestELS} — Warm)`;
            bestTimeText.className = 'text-[11px] font-bold text-cyan-400';
          } else {
            bestTimeText.textContent = `Best time to run: ${bestFormatted} (ELS ${bestELS} — ${calculateEnvironmentalLoad(0,0,0,0).category})`;
            bestTimeText.className = 'text-[11px] font-bold text-amber-400';
          }
        } else if (forecastSection) {
          forecastSection.style.display = 'none';
        }

        // Nudge banner visibility (shown only when no race time entered)
        const nudgeEl = document.getElementById('no-performance-nudge');
        if (nudgeEl) nudgeEl.classList.toggle('hidden', hasPerformance);
      }

      // Phase 2 placeholder resets — used when no valid race time exists.
      function resetPerformanceOutputs() {
        lastComputedPaces = null;
        renderD3PaceShiftChart(null);
        document.getElementById('vdot-score').textContent = "--";
        document.getElementById('runner-level').textContent = "Input Needed";
        document.getElementById('runner-level').className = "inline-block px-2.5 py-1 bg-slate-800 text-slate-400 text-[10px] font-black tracking-wide rounded-lg border border-slate-700/80 self-center uppercase font-mono";
        document.getElementById('vdot-description').textContent = "Start by entering your race distance and time above to see your VDOT level and get personalized pacing recommendations.";
        document.getElementById('zones-table-body').innerHTML = `
          <tr>
            <td colspan="5" class="px-6 py-10 text-center text-slate-500 font-bold italic bg-[#121B2E]">
              Please enter a valid race distance and race performance time to calculate target paces.
            </td>
          </tr>
        `;
        document.getElementById('zones-cards-container').innerHTML = `
          <div class="py-10 text-center text-slate-500 font-bold italic">
            Please enter a valid race distance and race performance time to calculate target paces.
          </div>
        `;
        ['equiv-5k', 'equiv-10k', 'equiv-half', 'equiv-full'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = '--:--'; });
        ['equiv-5k-weather', 'equiv-10k-weather', 'equiv-half-weather', 'equiv-full-weather'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = 'Adj: --'; });
        ['split-base-e', 'split-base-m', 'split-base-t', 'split-base-i', 'split-adj-e', 'split-adj-m', 'split-adj-t', 'split-adj-i'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = '--:--'; });
      }
```

- [x] **Step 3: Replace the empty-state guard**

Replace lines 1770-1779 (the comment `// Secure check to avoid NaN and Zero Division` plus the `if (distance <= 0 || totalSeconds <= 0) { ... }` block) with:

```js
        // Phase 1 — weather & advice. Always rendered, even without a race time.
        const weather = calculateEnvironmentalLoad(tempC, rh, state.windSpeedKmh, state.cloudCover);
        const t_dp = weather.t_dp;
        const m_pace = weather.m_pace;
        const els = weather.els;
        const elsCategory = weather.category;
        const elsColor = weather.color;

        const hasPerformance = distance > 0 && totalSeconds > 0;
        renderWeatherAndAdvice(weather, t_dp, m_pace, els, elsCategory, elsColor, tempC, rh, hasPerformance);

        // Phase 2 — performance outputs. Requires a valid race time.
        if (!hasPerformance) {
          resetPerformanceOutputs();
          scheduleSaveState();
          return;
        }
```

- [x] **Step 4: Delete the now-duplicated Phase 1 blocks**

Delete lines 1818-1892 in full — the block from `// Calculate Environmental Load Score` (line 1818) through the ELS breakdown display `}` (line 1892). These were moved into `renderWeatherAndAdvice()` in Step 2; keeping them would compute the same DOM writes a second time. (The `weather`/`t_dp`/`m_pace`/`els` consts are already defined at the top of `recalculate()` now, so nothing downstream breaks.)

Also delete lines 2095-2280 in full — the block from `// Actionable Coaching Advice System — ELS-based` (line 2095) through the forecast timeline `}` (line 2280). These were moved into `renderWeatherAndAdvice()` in Step 2.

- [x] **Step 5: Wire distance-aware multipliers into the predicted race times**

Replace lines 1907-1910 (the four `document.getElementById('equiv-*-weather')...` lines) with:

```js
        document.getElementById('equiv-5k-weather').textContent = `Adj: ${durationToFormattedTime(equiv5kMin * 60 * getDistancePaceMultiplier(m_pace, 5000))}`;
        document.getElementById('equiv-10k-weather').textContent = `Adj: ${durationToFormattedTime(equiv10kMin * 60 * getDistancePaceMultiplier(m_pace, 10000))}`;
        document.getElementById('equiv-half-weather').textContent = `Adj: ${durationToFormattedTime(equivHalfMin * 60 * getDistancePaceMultiplier(m_pace, 21097.5))}`;
        document.getElementById('equiv-full-weather').textContent = `Adj: ${durationToFormattedTime(equivFullMin * 60 * getDistancePaceMultiplier(m_pace, 42195))}`;
```

- [x] **Step 6: Verify the restructure is balanced**

Run: `npm run build`
Expected: build succeeds. Then search the file to confirm `renderWeatherAndAdvice(` is called exactly once (inside `recalculate()`), `resetPerformanceOutputs()` once, and there is exactly one `function recalculate()`.

- [x] **Step 7: Manual verification — empty state**

Run: `npm run dev`, open `http://localhost:3000/thermapace/`. Clear localStorage (DevTools → Application → Local Storage → delete `vdot_pace_state`) and reload.

- Coach tab shows: ELS meter with a real value (~Ideal at defaults), coaching advice, 5 recommendation cards, and the nudge banner.
- Setup tab shows VDOT "--", runner level "Input Needed", predicted times "--:--" / "Adj: --".
- Pacing tab shows the placeholder table/card and chart placeholder.
- Enter 5K in 20:00 → nudge banner disappears; predicted times populate; all tabs behave as before.

- [x] **Step 8: Manual verification — distance-aware times**

Set weather to a hot/humid preset (e.g. Extreme Oppressive 38°C/85%). Compare `Adj:` values: the Full Marathon penalty must be visibly larger than the 5K penalty (e.g. 5K +~10s, Full +~1min+). The baseline zone paces must be unchanged vs. before this task.

- [x] **Step 9: Run tests and commit**

Run: `npm run test`
Expected: 58 tests pass.

```bash
git add index.html
git commit -m "feat(coach): render weather advice without a race time; distance-aware race times"
```

---

### Task 5: Smart landing + nudge button

**Files:**
- Modify: `index.html` — smart landing after line 2923; nudge button listener after the feedback loop block (~line 2909)

**Interfaces:**
- Consumes: `switchTab` (line 2759), `state.activeTab` set by `loadState()`
- Produces: first-visit/no-race-time users land on the Coach tab; `#no-performance-nudge-btn` jumps to Setup

- [x] **Step 1: Add smart landing**

Immediately after `const hasSavedState = loadState();` (line 2923), insert:

```js
      // Smart landing: without a saved race time, open Coach for weather-first guidance.
      const savedRaceSeconds = state.hours * 3600 + state.minutes * 60 + state.seconds;
      if (!(state.distanceMeters > 0 && savedRaceSeconds > 0)) {
        state.activeTab = 'insights';
      }
```

- [x] **Step 2: Wire the nudge button**

Immediately after the feedback-loop listener block (the closing `}` of the `feedbackPanel.querySelectorAll(...)` forEach at ~line 2909, before `// Window resize debounced listener`), insert:

```js
      const nudgeBtn = document.getElementById('no-performance-nudge-btn');
      if (nudgeBtn) {
        nudgeBtn.addEventListener('click', () => switchTab('config'));
      }
```

- [x] **Step 3: Manual verification**

Run: `npm run dev`. Clear localStorage, reload → app opens on the **Coach** tab with weather-only guidance and the nudge visible. Click "Go to Setup" → Setup tab opens. Enter a race time → reload → app opens on the last-used tab (smart landing no longer forces Coach).

- [x] **Step 4: Run tests and commit**

Run: `npm run test`
Expected: 58 tests pass.

```bash
git add index.html
git commit -m "feat(onboarding): land race-time-less users on Coach; add nudge to Setup"
```

---

## Verification Checklist (End of Plan)

1. `npm run test` → 58/58 pass.
2. `npm run build` → succeeds.
3. **PWA:** `npm run preview` → SW registers without error; offline reload shows `offline.html`.
4. **Empty state:** no saved state → app opens on Coach; ELS meter, coaching, and recommendation grid populated from weather alone; nudge banner present; Setup/Pacing show placeholders.
5. **With race time:** all performance outputs populate; tabs persist normally; nudge hidden.
6. **Distance-aware:** hot conditions → Full marathon "Adj:" penalty visibly larger than 5K.
7. **Regression:** 5K in 20:00 still yields VDOT ~37.8; ELS/decision values unchanged from previous behavior for identical inputs.
8. No console errors in DevTools during the flows above.
