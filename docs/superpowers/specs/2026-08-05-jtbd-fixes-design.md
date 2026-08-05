# JTBD Fixes — Design Spec

> **Date:** 2026-08-05
> **Status:** Approved by user (brainstorming session)

Fixes the three highest-severity JTBD gaps found in the audit:

1. **Empty-state advice path** — new visitors can't get any guidance until they enter a race time, so the "is it safe / how hard today?" job is gated behind a VDOT calculation.
2. **PWA install failure** — `sw.js` precaches icons that don't exist, so the service worker never installs and offline is dead.
3. **Single global pace multiplier** — the same thermal penalty is applied to 5K through Full Marathon, over-penalizing the 5K and under-penalizing the Full.

---

## A. Smart Landing + Weather-First Coach Tab

### Goal

A first-time visitor (no saved race time) lands on the Coach tab and receives full safety/pace guidance from weather alone. VDOT unlocks the performance outputs (paces, equivalents, splits, chart).

### Why this works

The Coach tab's ELS meter, coaching advice, recommendation grid, and suggested actions only depend on ELS + heat tolerance — never VDOT. Currently they never render because `recalculate()` returns early at the empty-state guard.

### Changes (index.html only)

**1. Split `recalculate()` into two phases.**

- **Phase 1 — weather & advice (runs always):**
  - ELS calculation + category + factor breakdown
  - Dew point display + label
  - Multiplier badge
  - Coaching advice (pacing + hydration)
  - Training recommendations grid (5 types, confidence)
  - Suggested actions list
  - Forecast timeline + best-time (when weather synced)
  - AQI display
  - "Why?" progressive disclosure sections

- **Phase 2 — performance (only when `distance > 0 && totalSeconds > 0`):**
  - VDOT score + runner level + description
  - Predicted race times (baseline + adjusted)
  - Zone table / cards
  - Track splits
  - D3 pace-shift chart

When Phase 2 is skipped, reset its outputs to placeholders (`--`, "Input Needed", empty table) so stale values never linger.

The current early `return` at `index.html:1771` must be removed and replaced by the two-phase flow.

**2. Smart landing.**

At init, before `switchTab()` runs (`index.html:2982`), if no valid race time exists (`distanceMeters <= 0` or total time `<= 0`), default the active tab to `insights` instead of `config`. Returning users with a saved race time keep normal tab behavior.

**3. Coach-tab nudge.**

A slim one-line banner inside the Coach tab, visible only when no race time is entered:

> "No race time entered — showing weather-only guidance. Add a performance on Race Setup to unlock personalized paces."

Includes a button/link that calls `switchTab('config')`.

---

## B. Distance-Aware Race-Time Adjustment

### Goal

Longer race distances degrade more in heat. Currently one `m_pace` multiplier is applied to 5K, 10K, Half, and Full predicted times (`index.html:1907-1910`), which overstates 5K degradation and understates the Full.

### Model

Exposure-weighted multiplier:

```
adjTime = baseTime × (1 + (m_pace − 1) × weight)
```

Anchor weights (tunable constants):

| Distance | Weight |
|----------|--------|
| ≤ 5000 m | 0.50 |
| 10000 m  | 0.70 |
| 21097.5 m| 0.90 |
| ≥ 42195 m| 1.15 |

Weights interpolate linearly between anchors and clamp at the ends.

### Changes

**`src/engine.js`** — new exported function:

```js
export function getDistancePaceMultiplier(m_pace, distanceMeters) {
  // anchors, linear interpolation, clamp, return 1 + (m_pace - 1) * weight
}
```

Returns `1 + (m_pace − 1) × weight`, rounded to 4 decimals. `m_pace === 1.0` always returns `1.0`.

**`index.html`** — mirror the function (existing duplication pattern, "── Duplicated in src/engine.js for testing ── keep both in sync ──"), and replace direct `m_pace` on the four equiv time computations (lines 1907-1910) with `getDistancePaceMultiplier(m_pace, <distance>)`.

**`tests/distance-multiplier.test.js`** (new):

- Full penalty > Half > 10K > 5K for a hot scenario
- 5K penalty ≈ half the Full penalty
- Interpolation midpoint correctness (e.g. 15000 m between 0.70 and 0.90)
- Clamping below 5000 and above 42195
- `m_pace = 1.0` returns `1.0` for every distance

---

## C. PWA Icon + Offline Fix

### Goal

Service worker installs and the offline fallback actually works.

### Root cause

`sw.js` precaches `/thermapace/icon-192.png` and `/thermapace/icon-512.png` (`sw.js:5-6`), but neither file exists in `public/`. `cache.addAll()` rejects → install fails → no offline, no install prompt. The manifest also points icons at a flaticon CDN URL.

### Changes

1. **Generate local icons:** `public/icon-192.png` and `public/icon-512.png` — brand-dark background with cyan "TP" monogram. Generated via a one-off PowerShell/System.Drawing script; icons committed as binary artifacts.
2. **`public/manifest.json`:** point the `icons` array at the local paths (`/thermapace/icon-192.png`, `/thermapace/icon-512.png`), keeping sizes/purpose.
3. **`public/sw.js`:** keep the two icon entries in `STATIC_ASSETS` and add `/thermapace/offline.html` so the fallback page is precached.
4. **Verify:** `npm run build` (icons copied to dist), serve locally, confirm SW installs and an offline reload serves `offline.html`.

---

## Testing & Verification

- **Vitest:** new `distance-multiplier.test.js`; existing 48 tests (ELS, decision engine, AQI) must stay green.
- **Manual UX checks:**
  - Clear localStorage → app opens on Coach tab with weather-only guidance; Setup/Pacing show placeholders.
  - Enter a race time → all performance outputs populate; tabs behave normally.
  - Hot weather scenario → 5K "Adj" penalty visibly smaller than Full "Adj" penalty.
  - SW registers and installs; offline reload shows `offline.html`.
- **No unrelated refactoring.** The `calculateEnvironmentalLoad` duplication between `index.html` and `src/engine.js` is preserved per existing pattern (fixing it is out of scope).

## Out of Scope

- AQI feeding into recommendations (display-only stays).
- Feedback-loop auto-personalization.
- Location persistence / daily re-sync.
- Any change to zone-pace multipliers (race times only).
