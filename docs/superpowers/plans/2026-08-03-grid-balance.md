# Grid Balance — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Balance the height/width dimensions of the grids across Setup and Pacing tabs so that left and right columns appear visually harmonious — no card looks truncated or has excess empty space below it.

**Architecture:** Force both columns in each tab to equal height using CSS Grid's natural `align-items: stretch` (already default) + explicit `min-h` on the shorter sections. For Setup tab: left section (Performance) needs `min-h` to match right section (Weather). For Pacing tab: left section (Chart) needs a taller min-height to match the table on the right.

**Tech Stack:** Vanilla JS, Tailwind CSS 4, Lucide Icons

## Global Constraints

- All changes in `C:\Github\(Web app)\thermapace\index.html`
- No new files created
- No test modifications (tests cover engine logic, not DOM layout)
- Preserve existing Tailwind class conventions
- Preserve all element IDs (JS references them for updates)

---

## Current State Analysis

**Setup Tab (lines 350-622):**
- Grid: `grid grid-cols-1 lg:grid-cols-12 gap-6`
- Left section (line 353): `lg:col-span-6` — Performance card (distance presets + time inputs + VDOT profile)
- Right section (line 439): `lg:col-span-6` — Weather card (sync + 4 sliders + heat tolerance)
- **Problem:** Right card is taller (~75% viewport) than left card (~65%). Big gap below left card.

**Pacing Tab (lines 623-724):**
- Grid: `grid grid-cols-1 lg:grid-cols-12 gap-6`
- Left section (line 626): `lg:col-span-6` — Chart card (Thermal Impact visualization, ~55% viewport height)
- Right section (line 655): `lg:col-span-6` — Table card (Adjusted Paces by Zone, ~65% viewport height)
- **Problem:** Chart is shorter than table. Gap below chart.

---

## Implementation

### Task 1: Balance Setup Tab Grid Heights

**Files:**
- Modify: `C:\Github\(Web app)\thermapace\index.html` (line 353, line 439)

**Interfaces:**
- Consumes: Existing grid structure at line 350
- Produces: Equal-height columns in Setup tab

- [ ] **Step 1: Add `h-full` and `min-h-[480px]` to left section**

On line 353, change:
```html
<section class="lg:col-span-6 flex flex-col gap-6">
```
to:
```html
<section class="lg:col-span-6 flex flex-col gap-6 h-full min-h-[480px]">
```

- [ ] **Step 2: Add `h-full` to right section**

On line 439, change:
```html
<section class="lg:col-span-6 flex flex-col gap-6">
```
to:
```html
<section class="lg:col-span-6 flex flex-col gap-6 h-full min-h-[480px]">
```

- [ ] **Step 3: Add `flex-1` to both card-premium divs**

On line 356, change:
```html
<div class="card-premium bg-brand-panel border border-slate-800/80 rounded-xl p-5 sm:p-6 shadow-xl transition-all duration-300 hover:border-slate-700/50">
```
to:
```html
<div class="card-premium bg-brand-panel border border-slate-800/80 rounded-xl p-5 sm:p-6 shadow-xl transition-all duration-300 hover:border-slate-700/50 flex-1">
```

On line 441, change:
```html
<div class="card-premium bg-brand-panel border border-slate-800/80 rounded-xl p-5 sm:p-6 shadow-xl transition-all duration-300 hover:border-slate-700/50">
```
to:
```html
<div class="card-premium bg-brand-panel border border-slate-800/80 rounded-xl p-5 sm:p-6 shadow-xl transition-all duration-300 hover:border-slate-700/50 flex-1">
```

- [ ] **Step 4: Verify visually**

Open `index.html` in browser, verify both columns in Setup tab appear equal height. The left card should stretch to match the right card's height, with equal spacing below both.

---

### Task 2: Balance Pacing Tab Grid Heights

**Files:**
- Modify: `C:\Github\(Web app)\thermapace\index.html` (line 626, line 655)

**Interfaces:**
- Consumes: Existing grid structure at line 623
- Produces: Equal-height columns in Pacing tab

- [ ] **Step 1: Add `h-full` and `min-h-[480px]` to left section (chart)**

On line 626, change:
```html
<section class="lg:col-span-6 flex flex-col gap-6">
```
to:
```html
<section class="lg:col-span-6 flex flex-col gap-6 h-full min-h-[480px]">
```

- [ ] **Step 2: Add `h-full` and `min-h-[480px]` to right section (table)**

On line 655, change:
```html
<section class="lg:col-span-6 flex flex-col gap-6">
```
to:
```html
<section class="lg:col-span-6 flex flex-col gap-6 h-full min-h-[480px]">
```

- [ ] **Step 3: Add `flex-1` to both card-premium divs**

On line 628, change:
```html
<div class="card-premium bg-brand-panel border border-slate-800/80 rounded-xl p-5 sm:p-6 shadow-xl transition-all duration-300 hover:border-slate-700/50 flex flex-col gap-4">
```
to:
```html
<div class="card-premium bg-brand-panel border border-slate-800/80 rounded-xl p-5 sm:p-6 shadow-xl transition-all duration-300 hover:border-slate-700/50 flex flex-col gap-4 flex-1">
```

On line 658, change:
```html
<div class="card-premium bg-brand-panel border border-slate-800/80 rounded-xl overflow-hidden flex flex-col shadow-xl hover:border-slate-700/50 transition-all duration-300">
```
to:
```html
<div class="card-premium bg-brand-panel border border-slate-800/80 rounded-xl overflow-hidden flex flex-col shadow-xl hover:border-slate-700/50 transition-all duration-300 flex-1">
```

- [ ] **Step 4: Increase chart container min-height**

On line 628, the chart card already has `flex flex-col gap-4`. To make the chart taller to fill the card, ensure the chart container (`#thermal-impact-chart-container` or the SVG) has a min-height.

Look for the chart container div and add `min-h-[350px]` or adjust the D3 chart's height in JS (line ~2095). The exact change depends on how the chart is rendered.

- [ ] **Step 5: Verify visually**

Open `index.html` in browser, verify both columns in Pacing tab appear equal height. The chart should stretch to match the table's height.

---

### Task 3: Verify Desktop and Mobile Responsiveness

- [ ] **Step 1: Test on desktop (1440px+)**

Verify:
- Setup tab: Both cards equal height, no excess whitespace
- Pacing tab: Chart and table equal height
- Predicted Race Times strip sits cleanly below both Setup columns

- [ ] **Step 2: Test on tablet (768px-1024px)**

Verify:
- Single column layout works
- Cards stack vertically without weird gaps

- [ ] **Step 3: Test on mobile (375px)**

Verify:
- Single column layout
- No horizontal overflow
- All content readable

---

## Success Criteria

1. **Setup tab:** Left (Performance) and right (Weather) cards are visually equal height on desktop
2. **Pacing tab:** Chart and table cards are visually equal height on desktop
3. **No regression:** All existing functionality works, no broken layouts
4. **Mobile responsive:** Single column layout still works on small screens
