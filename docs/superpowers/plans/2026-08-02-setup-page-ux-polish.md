# Setup Page UX Polish — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Improve the Setup page's clarity, reduce confusion for first-time users, and fix display bugs — all via text/HTML edits in `index.html`.

**Architecture:** Single-file vanilla JS app. All changes are inline HTML text edits and one small JS guard fix in `index.html`. No new files, no component splits, no framework changes. Tests (Vitest) cover engine logic only and remain untouched.

**Tech Stack:** Vanilla JS, Tailwind CSS 4, Lucide Icons, Vite 6

## Global Constraints

- All changes in `C:\Github\(Web app)\thermapace\index.html` unless noted
- No new files created
- No test modifications (tests cover engine logic, not DOM text)
- Preserve existing Tailwind class conventions (uppercase tracking-widest for headers, text-[11px] for labels, etc.)
- Preserve existing color scheme (brand-accent cyan, brand-amberAccent orange, slate-400 for labels)

---

## File Map

| File | Changes |
|------|---------|
| `index.html:360` | Section header text |
| `index.html:362` | Remove VDOT Calculator badge |
| `index.html:370-374` | Distance preset button labels |
| `index.html:381` | Custom distance label |
| `index.html:388` | Equivalent distance label |
| `index.html:432-434` | VDOT description initial text |
| `index.html:440-442` | Section header text |
| `index.html:446,451` | "Preset" → remove word |
| `index.html:478` | Section header text |
| `index.html:488` | Weather status text |
| `index.html:595` | Weather Impact Index label |
| `index.html:611-612` | Heat tolerance label + subtext |
| `index.html:1798` | Negative VDOT display guard |

---

### Task 1: Fix Negative VDOT Display Bug

**Files:**
- Modify: `index.html:1798`

**Interfaces:**
- Consumes: `vdot` (number from VDOT calculation)
- Produces: `vdotDisplayVal` (string for DOM display)

This is the only JS logic change. It prevents negative VDOT values from appearing in the description text.

- [ ] **Step 1: Locate the VDOT display line**

Open `index.html` and find line 1798:
```javascript
document.getElementById('vdot-description').textContent = `${level.desc} Your calculated VDOT score of ${vdotDisplayVal} is optimized based on Jack Daniels' running formulas and represents your steady-state running potential.`;
```

- [ ] **Step 2: Add guard for negative VDOT**

Find the `vdotDisplayVal` assignment at line 1776:
```javascript
const vdotDisplayVal = isNaN(vdot) || !isFinite(vdot) ? "--" : vdot.toFixed(1);
```

Replace with:
```javascript
const vdotDisplayVal = (isNaN(vdot) || !isFinite(vdot) || vdot < 0) ? "--" : vdot.toFixed(1);
```

- [ ] **Step 3: Verify**

Run the dev server and test:
1. Open the app in browser
2. Confirm VDOT shows "--" on empty state (no negative values in description)
3. Enter a valid race (5K in 20:00) — confirm VDOT calculates normally (~37.8)
4. Run tests: `npx vitest run` — all should pass (no engine logic changed)

- [ ] **Step 4: Commit**

```bash
git add index.html
git commit -m "fix: prevent negative VDOT values from appearing in description"
```

---

### Task 2: Initialize State to Clean Empty State

**Files:**
- Modify: `index.html:1153`

**Interfaces:**
- Consumes: `state` object initialization
- Produces: Clean empty state on first load

- [ ] **Step 1: Change default minutes from 20 to 0**

Find line 1153:
```javascript
minutes: 20,
```

Replace with:
```javascript
minutes: 0,
```

- [ ] **Step 2: Update time input default values**

Find lines 401, 405, 409 — the `value` attributes on the time inputs:

Line 401: `value="0"` — keep as-is
Line 405: `value="20"` — change to `value="0"`
Line 409: `value="0"` — keep as-is

So line 405 becomes:
```html
<input type="number" id="time-minutes" min="0" max="59" value="0" class="...">
```

- [ ] **Step 3: Verify**

1. Clear localStorage (DevTools → Application → Local Storage → clear `vdot_pace_state`)
2. Reload page — VDOT should show "--", runner level "Input Needed"
3. All time inputs should show 0
4. No negative or erroneous values in description

- [ ] **Step 4: Commit**

```bash
git add index.html
git commit -m "fix: initialize state to clean empty state on first load"
```

---

### Task 3: Remove Misleading VDOT Calculator Badge

**Files:**
- Modify: `index.html:362`

**Interfaces:** None — purely cosmetic removal.

- [ ] **Step 1: Remove the badge span**

Find lines 361-362:
```html
            </h2>
            <span class="text-[10px] font-bold px-2.5 py-1 bg-brand-accent/10 text-brand-accent rounded border border-brand-accent/20 uppercase font-mono">VDOT Calculator</span>
```

Replace with:
```html
            </h2>
```

(Remove the entire `<span>` element. The `</h2>` closing tag stays.)

- [ ] **Step 2: Verify**

1. Visual check — the badge should be gone from the Performance Metric header
2. The card header should now only show the target icon + "1. Performance Metric"

- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "fix: remove misleading VDOT Calculator badge that appeared clickable"
```

---

### Task 4: Rename Distance Preset Labels

**Files:**
- Modify: `index.html:370-374`

**Interfaces:** None — button labels only. The `data-meters` attributes remain unchanged.

- [ ] **Step 1: Update button labels**

Find lines 370-374. Replace the five button elements:

Current:
```html
<button type="button" data-meters="1609.34" class="btn-press ...">1M</button>
<button type="button" data-meters="5000" class="btn-press ...">5K</button>
<button type="button" data-meters="10000" class="btn-press ...">10K</button>
<button type="button" data-meters="21097.5" class="btn-press ...">Half</button>
<button type="button" data-meters="42195" class="btn-press ...">Full</button>
```

New:
```html
<button type="button" data-meters="1609.34" class="btn-press ...">1 Mi</button>
<button type="button" data-meters="5000" class="btn-press ...">5K</button>
<button type="button" data-meters="10000" class="btn-press ...">10K</button>
<button type="button" data-meters="21097.5" class="btn-press ...">Half M</button>
<button type="button" data-meters="42195" class="btn-press ...">Marathon</button>
```

- [ ] **Step 2: Verify**

1. Visual check — buttons should show "1 Mi", "5K", "10K", "Half M", "Marathon"
2. Click each button — confirm distance presets still work (custom distance input updates, VDOT recalculates)

- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "fix: clarify distance preset labels (Half M, Marathon, 1 Mi)"
```

---

### Task 5: Clean Up VDOT Section Labels

**Files:**
- Modify: `index.html:440-442` (section header)
- Modify: `index.html:446` (5K label)
- Modify: `index.html:451` (10K label)

**Interfaces:** None — label text only.

- [ ] **Step 1: Rename section header**

Find lines 440-442:
```html
<h3 class="text-xs font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
  <i data-lucide="award" class="w-4 h-4 text-brand-accent"></i>
  <span>Equivalent Race Performance Profiles</span>
</h3>
```

Replace `<span>Equivalent Race Performance Profiles</span>` with:
```html
<span>Predicted Race Times</span>
```

- [ ] **Step 2: Rename "5K Preset" to "5K"**

Find line 446:
```html
<span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">5K Preset</span>
```

Replace with:
```html
<span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">5K</span>
```

- [ ] **Step 3: Rename "10K Preset" to "10K"**

Find line 451:
```html
<span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">10K Preset</span>
```

Replace with:
```html
<span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">10K</span>
```

- [ ] **Step 4: Verify**

1. Visual check — header reads "Predicted Race Times"
2. Cards show "5K", "10K", "Half Marathon", "Full Marathon" (Half/Full were already full names in the equiv cards)

- [ ] **Step 5: Commit**

```bash
git add index.html
git commit -m "fix: simplify VDOT section labels (Predicted Race Times, remove Preset)"
```

---

### Task 6: Improve Thermal Engine Section

**Files:**
- Modify: `index.html:478` (section header)
- Modify: `index.html:488` (weather status)
- Modify: `index.html:595` ( Weather Impact Index label)
- Modify: `index.html:611-612` (heat tolerance)

**Interfaces:** None — label text only.

- [ ] **Step 1: Rename section header**

Find line 478:
```html
2. Thermal Engine
```

Replace with:
```html
Weather Conditions
```

- [ ] **Step 2: Improve weather status text**

Find line 488:
```html
<span id="weather-status" class="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wide">Ready</span>
```

Replace `Ready` with `No location set`:
```html
<span id="weather-status" class="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wide">No location set</span>
```

- [ ] **Step 3: Rename Weather Impact Index**

Find line 595:
```html
<span class="block text-slate-400 font-bold text-[10px] mb-1.5 uppercase tracking-wider" id="metric-title-indicator">Weather Impact Index</span>
```

Replace `Weather Impact Index` with `Environmental Load Score`:
```html
<span class="block text-slate-400 font-bold text-[10px] mb-1.5 uppercase tracking-wider" id="metric-title-indicator">Environmental Load Score</span>
```

- [ ] **Step 4: Improve heat tolerance description**

Find lines 611-612:
```html
<span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Heat Tolerance</span>
<span class="block text-[10px] text-slate-500 font-medium mt-0.5">Adjusts recommendation thresholds</span>
```

Replace the subtext span:
```html
<span class="block text-[10px] text-slate-500 font-medium mt-0.5">How well you handle heat — lower = more conservative pace adjustments</span>
```

- [ ] **Step 5: Verify**

1. Header shows "Weather Conditions" (no number)
2. Weather status shows "No location set" initially
3. Indicator label reads "Environmental Load Score"
4. Heat tolerance subtext explains the setting

- [ ] **Step 6: Commit**

```bash
git add index.html
git commit -m "fix: improve Thermal Engine section labels and descriptions"
```

---

### Task 7: Polish Remaining Labels

**Files:**
- Modify: `index.html:360` (section header)
- Modify: `index.html:381` (custom distance label)
- Modify: `index.html:388` (equivalent distance label)

**Interfaces:** None — label text only.

- [ ] **Step 1: Rename Performance Metric header**

Find line 360:
```html
1. Performance Metric
```

Replace with:
```html
Race Performance
```

- [ ] **Step 2: Rename Custom Distance label**

Find line 381:
```html
<label for="custom-distance" class="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Custom Distance (m)</label>
```

Replace with:
```html
<label for="custom-distance" class="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Custom Distance (meters)</label>
```

- [ ] **Step 3: Rename Equivalent Distance label**

Find line 388:
```html
<label class="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Equivalent Distance</label>
```

Replace with:
```html
<label class="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">In Miles / Km</label>
```

- [ ] **Step 4: Verify**

1. Left card header shows "Race Performance" (no number)
2. Custom distance label shows "Custom Distance (meters)"
3. Read-only field label shows "In Miles / Km"

- [ ] **Step 5: Commit**

```bash
git add index.html
git commit -m "fix: polish remaining Setup page labels for clarity"
```

---

## Verification Checklist

After all tasks, run through this manually:

1. **Empty state:** Clear localStorage, reload — VDOT "--", "Input Needed", all times 0
2. **Distance presets:** Click each — custom distance updates, VDOT calculates
3. **Time entry:** Enter 5K in 25:00 — VDOT ~31.2, runner level "Beginner"
4. **Weather sync:** Search a city — status changes from "No location set" to synced state
5. **Heat tolerance:** Click each — confirm subtext is visible
6. **Equiv cards:** Show predicted times after VDOT calculation
7. **Run tests:** `npx vitest run` — all pass
8. **Dev server:** `npm run dev` — no console errors

---

## Summary of All Text Changes

| Location | Before | After |
|----------|--------|-------|
| Line 360 | `1. Performance Metric` | `Race Performance` |
| Line 362 | `VDOT Calculator` badge | *(removed)* |
| Line 370 | `1M` | `1 Mi` |
| Line 373 | `Half` | `Half M` |
| Line 374 | `Full` | `Marathon` |
| Line 381 | `Custom Distance (m)` | `Custom Distance (meters)` |
| Line 388 | `Equivalent Distance` | `In Miles / Km` |
| Line 405 | `value="20"` | `value="0"` |
| Line 440 | `Equivalent Race Performance Profiles` | `Predicted Race Times` |
| Line 446 | `5K Preset` | `5K` |
| Line 451 | `10K Preset` | `10K` |
| Line 478 | `2. Thermal Engine` | `Weather Conditions` |
| Line 488 | `Ready` | `No location set` |
| Line 595 | `Weather Impact Index` | `Environmental Load Score` |
| Line 612 | `Adjusts recommendation thresholds` | `How well you handle heat — lower = more conservative pace adjustments` |
| Line 1153 | `minutes: 20` | `minutes: 0` |
| Line 1776 | negative VDOT guard | add `vdot < 0` check |
