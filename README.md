<div align="center">

  <h1>ThermaPace VDOT</h1>
  <p><strong>Thermal Athletic Performance Engine</strong></p>
  <p>VDOT-based pace calculator with real-time weather-aware training recommendations.</p>

  <p>
    <a href="https://scmlewis.github.io/thermapace/"><strong>Launch App »</strong></a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript 5" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
    <img src="https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white" alt="Vite 6" />
    <img src="https://img.shields.io/badge/Vitest-4-729B1B?logo=vitest&logoColor=white" alt="Vitest" />
    <img src="https://img.shields.io/badge/PWA-Ready-5A0FC8" alt="PWA Ready" />
    <img src="https://img.shields.io/badge/Open--Meteo-API-Free-FF6B35" alt="Open-Meteo API" />
    <img src="https://img.shields.io/badge/license-Apache_2.0-blue" alt="License" />
  </p>

</div>

---

---

## Why this exists

Most pace calculators pretend weather doesn't exist. ThermaPace takes today's heat, humidity and temperature and tells you how much to slow down — turning a generic VDOT number into a training decision you'd actually make before a run.

## Features

### Environmental Load Score (ELS)
A 0–100 composite score derived from four environmental factors, weighted according to WBGT research on athletic heat stress:

| Factor | Range | What It Captures |
|--------|-------|------------------|
| **Humidity** | 0–50 | Dew-point driven — dominant factor in evaporative cooling |
| **Temperature** | 0–30 | Air temperature — secondary to humidity's effect on cooling |
| **Solar** | 0–10 | Clear-sky radiation load — modified by cloud cover |
| **Wind** | 0–10 | Convective cooling (subtracted) — real but diminishing returns |

Five categories: **Ideal** · **Warm** · **Demanding** · **High Stress** · **Extreme**

### Decision Engine
- **5 Training Types** — Easy, Long, Marathon, Threshold, Intervals — each with individual sensitivity to heat
- **4 Recommendation Levels** — Recommended, Acceptable, Modify, Avoid
- **Confidence Scores** — 55–95% based on proximity to category boundaries
- **Actionable Outputs** — pace adjustments, workout swaps, hydration, timing, duration guidance

### Config Tab
- **VDOT Calculator** — enter any race distance and time to compute VDOT score
- **Equivalent Race Times** — baseline and weather-adjusted predictions for 5K, 10K, Half, Full
- **Runner Level Classification** — Beginner through International Elite based on VDOT
- **Smart Weather Sync** — search any city or use GPS to pull live weather from Open-Meteo
- **Weather Presets** — quick-load Standard, Subtropical Humid, Desert Dry Heat, Extreme Oppressive
- **4 Environmental Sliders** — temperature, humidity, wind speed, cloud cover
- **Heat Tolerance Setting** — Low / Medium / High adjusts recommendation thresholds

### Pacing Tab
- **Native SVG Pace Shift Chart** — zero-dependency, keyboard-accessible bar chart showing seconds-per-km/mi penalty across all 5 training zones
- **Training Zone Grid** — baseline vs. weather-adjusted paces for **Easy (E), Marathon (M), Threshold (T), Interval (I), and Repetition (R)** zones with pace/speed toggle
- **Global Metric/Imperial Toggle** — switch between km/°C/km/h and mi/°F/mph from the top header (or press `U`)

### Coach Tab
- **ELS Meter & AQI Overrides** — animated score display with factor breakdown, nighttime solar awareness, and Air Quality Index safety overrides
- **Selectable Training Recommendations** — click any of the 5 workout cards to tailor Suggested Actions and highlight the matching Track Split zone
- **Interactive Hourly Forecast** — click any hour bar to simulate its weather & paces across the app, with city-timezone-accurate best-window detection
- **Scenario Comparison & Share Links** — pin up to 3 scenarios side-by-side and share configurations via compact URL parameters
- **Track Split Calculator** — per-zone lap times for 200m, 400m, 800m, 1km, 1 mile, and 5km intervals

### Personalisation
- **Feedback Loop** — rate each recommendation (Too conservative / Just right / Too aggressive); pattern analysis after 10+ entries suggests heat tolerance adjustments
- **Copy Pacing Card** — formatted text summary to clipboard with VDOT, weather, adjusted paces, and coaching advice

### PWA & Offline
- **Installable** — PWA manifest with service worker for offline caching
- **Offline Fallback** — graceful degradation when network is unavailable
- **State Persistence** — all inputs and preferences saved to localStorage

## Tech Stack

| Layer | Technology |
|-------|-----------|
| UI | Modular TypeScript (strict), Tailwind CSS 4, Bundled Lucide Icons |
| Visualization | Native Responsive Accessible SVG Chart (zero external JS CDNs) |
| Fonts | Inter, JetBrains Mono, Outfit |
| Dev Server | Vite 6 |
| Testing | Vitest + happy-dom (unit & DOM integration tests) |
| Weather Data | Open-Meteo API (free, no key required) |
| Geolocation | Browser Geolocation API |
| PWA | Service Worker with cache-first static / network-first weather |
| Persistence | localStorage |
| CI/CD | GitHub Actions |
| Deployment | GitHub Pages |

## Getting Started

```bash
# Clone the repo
git clone https://github.com/scmlewis/thermapace.git
cd thermapace

# Install dependencies
npm install

# Start dev server
npm run dev
```

The app runs at `http://localhost:3000/thermapace/`.

> **Note:** Weather search is powered by the free [Open-Meteo API](https://open-meteo.com/) — no API key needed. Geolocation requires browser permission.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server (port 3000) |
| `npm run build` | Build for production to `dist/` |
| `npm run preview` | Preview production build locally |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run test` | Run unit & DOM integration tests (Vitest) |
| `npm run test:watch` | Run tests in watch mode |

## Project Structure

```
thermapace/
├── index.html                 — Clean semantic HTML shell (~500 lines)
├── src/
│   ├── main.ts                — App controller, events, shortcuts, PWA lifecycle
│   ├── engine.ts              — Core VDOT, ELS, AQI, forecast & decision engine
│   ├── format.ts              — Pace, duration, wind, temp & AQI formatters
│   ├── state.ts               — Typed state, persistence, URL share & scenarios
│   ├── weather.ts             — Open-Meteo geocoding, forecast & AQI client
│   ├── icons.ts               — Tree-shaken local Lucide icon registry
│   ├── style.css              — Tailwind CSS 4 theme & custom styles
│   └── ui/
│       ├── chart.ts           — Zero-dependency accessible SVG pace-shift chart
│       ├── components.ts      — Collapsibles, cancelable tweens, toasts, focus trap
│       └── render.ts          — Tab renderers, interactive forecast & compare UI
├── tests/                     — Unit & happy-dom integration test suites
├── public/
│   ├── manifest.json          — PWA manifest
│   ├── sw.js                  — Service worker (network-first app shell & weather/AQI)
│   ├── offline.html           — Offline fallback page
│   ├── robots.txt             — Search engine directives
│   └── sitemap.xml            — Site map
├── .github/workflows/
│   └── deploy.yml             — GitHub Actions CI/CD (typecheck, test, build, deploy)
├── package.json
├── vite.config.ts
└── tsconfig.json
```

## What It Does

ThermaPace answers one question: **"Given today's environmental conditions, what should I do differently during today's run?"**

It calculates precise training paces using the **Jack Daniels VDOT system** and adjusts them via a WBGT-inspired **Environmental Load Score** that models how temperature, humidity, wind, and solar radiation affect thermoregulation during exercise.

Built for runners who train and race in varying climates — from cool morning intervals to sweltering afternoon long runs.

## Core Engine

| Function | Purpose |
|----------|---------|
| `calculateEnvironmentalLoad(tempC, rh, wind, cloud)` | WBGT-inspired 0–100 ELS score |
| `getRecommendation(els, type, heatTolerance)` | Training-type-specific recommendation level |
| `getConfidence(els, type)` | Confidence percentage (55–95%) |
| `TRAINING_TYPES` | 5 training types with sensitivity and max ELS thresholds |

## ELS Methodology

The Environmental Load Score is a humidity-dominant model inspired by **WBGT (Wet Bulb Globe Temperature)**, the international standard for athletic heat stress used by OSHA, NCAA, ACSM, and World Athletics.

**Why humidity dominates:** Evaporative cooling (sweating) is the body's primary heat-dissipation mechanism during exercise. Humidity directly determines how effectively sweat can evaporate. WBGT weights the wet-bulb temperature component at 70% for this reason.

**Category thresholds** are calibrated against WBGT research on marathon performance (Ely et al. 2007) and ACSM/NATA activity-restriction flags:

| ELS Range | Category | WBGT Equivalent | Guidance |
|-----------|----------|-----------------|----------|
| 0–20 | Ideal | < 18 °C | No restrictions |
| 20–40 | Warm | 18–23 °C | Minor adjustments |
| 40–60 | Demanding | 23–28 °C | Pace reduction needed |
| 60–80 | High Stress | 28–32 °C | Significant modification |
| 80–100 | Extreme | > 32 °C | Avoid intense training |

## License

Apache 2.0
---

If this saved you time or gave you an idea, a ⭐ on the repo is appreciated — it helps others find it.
