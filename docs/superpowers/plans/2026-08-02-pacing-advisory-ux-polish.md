# Pacing & Advisory Tabs UX Polish — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Improve clarity and reduce jargon across the Pacing and Advisory tabs — all via text/HTML edits in `index.html`.

**Architecture:** Single-file vanilla JS app. All changes are inline HTML text edits in `index.html`. No new files, no JS logic changes, no test changes.

**Tech Stack:** Vanilla JS, Tailwind CSS 4, Lucide Icons, Vite 6

## Global Constraints

- All changes in `C:\Github\(Web app)\thermapace\index.html`
- No new files created
- No test modifications (tests cover engine logic, not DOM text)
- Preserve existing Tailwind class conventions
- Preserve all element IDs (JS references them for dynamic updates)

---

## File Map

### Pacing Tab
| Line | Current | Change |
|------|---------|--------|
| 632 | `3. Thermal Impact: Pace Shift Analysis` | Remove numbering |
| 634 | `D3.js Visualization` badge | Remove |
| 637-639 | Chart description text | Rewrite (less technical) |
| 644-646 | Chart placeholder text | Rewrite |
| 662 | `Target Pace Strategy Grid` | Rename |
| 677 | `Metric (km)` | Simplify |
| 681 | `Imperial (mi)` | Simplify |
| 704-706 | Table empty state text | Keep (shared with mobile) |
| 751-754 | ELS scale labels | Fix labels |

### Advisory Tab
| Line | Current | Change |
|------|---------|--------|
| 771 | `Coaching Advisory & Insights` | Rename |
| 799 | `Calculations verified by VDOT regression matrices` | Remove |
| 802-805 | `Rate this` button | Add context |
| 902 | `Dynamic Track Split & Target Multiplier` | Rename |
| 903 | Subtitle text | Keep |
| 913 | `Interval:` label | Rename |

---

### Task 1: Pacing Tab — Remove Numbering and Tech Badge

**Files:**
- Modify: `index.html:632-634`

**Interfaces:** None — label text only.

- [ ] **Step 1: Remove section number from chart header**

Find line 632:
```html
<span>3. Thermal Impact: Pace Shift Analysis</span>
```

Replace with:
```html
<span>Thermal Impact: Pace Shift Analysis</span>
```

- [ ] **Step 2: Remove D3.js badge**

Find line 634:
```html
<span class="text-[10px] font-bold px-2.5 py-1 bg-brand-amberAccent/10 text-brand-amberAccent rounded border border-brand-amberAccent/20 uppercase font-mono">D3.js Visualization</span>
```

Delete the entire line (remove the `<span>` element).

- [ ] **Step 3: Verify**

1. Chart header shows "Thermal Impact: Pace Shift Analysis" (no "3." prefix)
2. No "D3.js Visualization" badge appears
3. Run `npx vitest run` — all pass

- [ ] **Step 4: Commit**

```bash
git add index.html
git commit -m "fix: remove section numbering and D3.js badge from Pacing tab"
```

---

### Task 2: Pacing Tab — Rewrite Chart Description and Placeholder

**Files:**
- Modify: `index.html:637-639` (chart description)
- Modify: `index.html:644-646` (chart placeholder)
- Modify: `index.html:2105-2107` (JS dynamic chart description)

**Interfaces:** None — text content only. The JS at lines 2105-2107 sets `chartDescEl.textContent` dynamically based on metric/imperial, so both variants need updating.

- [ ] **Step 1: Rewrite static chart description**

Find lines 637-639:
```html
<p class="text-xs text-slate-300 font-medium leading-relaxed" id="chart-description-text">
  This chart dynamically visualizes the additional time penalty (seconds per kilometer) added to each training zone due to thermal strain. Slower zones have a larger baseline duration, resulting in a higher total seconds-per-kilometer shift.
</p>
```

Replace the text content (keep the `<p>` tag and attributes):
```html
<p class="text-xs text-slate-300 font-medium leading-relaxed" id="chart-description-text">
  Shows how many seconds per kilometer the heat adds to each training pace. Slower paces accumulate a larger time penalty because they spend more time in the heat per kilometer.
</p>
```

- [ ] **Step 2: Rewrite chart placeholder text**

Find lines 644-646:
```html
<div id="chart-placeholder" class="py-12 text-center text-slate-500 font-bold italic text-sm">
  Provide performance inputs and increase temperature/humidity to generate thermal impact visualization.
</div>
```

Replace the text content:
```html
<div id="chart-placeholder" class="py-12 text-center text-slate-500 font-bold italic text-sm">
  Enter a race time and set weather conditions to see how heat affects each pace zone.
</div>
```

- [ ] **Step 3: Rewrite dynamic chart description (metric variant)**

Find lines 2105-2107 in the JS:
```javascript
chartDescEl.textContent = isMetric
  ? "This chart dynamically visualizes the additional time penalty (seconds per kilometer) added to each training zone due to thermal strain. Slower zones have a larger baseline duration, resulting in a higher total seconds-per-kilometer shift."
  : "This chart dynamically visualizes the additional time penalty (seconds per mile) added to each training zone due to thermal strain. Slower zones have a larger baseline duration, resulting in a higher total seconds-per-mile shift.";
```

Replace with:
```javascript
chartDescEl.textContent = isMetric
  ? "Shows how many seconds per kilometer the heat adds to each training pace. Slower paces accumulate a larger time penalty because they spend more time in the heat per kilometer."
  : "Shows how many seconds per mile the heat adds to each training pace. Slower paces accumulate a larger time penalty because they spend more time in the heat per mile.";
```

- [ ] **Step 4: Verify**

1. Chart description reads clearly without jargon
2. Placeholder text gives a clear call to action
3. Switch between Metric/Imperial — chart description updates correctly
4. Run `npx vitest run` — all pass

- [ ] **Step 5: Commit**

```bash
git add index.html
git commit -m "fix: rewrite Pacing tab chart description and placeholder for clarity"
```

---

### Task 3: Pacing Tab — Fix ELS Scale and Grid Header

**Files:**
- Modify: `index.html:751-754` (ELS scale labels)
- Modify: `index.html:662` (grid header)

**Interfaces:** None — text only.

- [ ] **Step 1: Fix ELS scale labels**

Find lines 751-754:
```html
<div class="flex justify-between text-[10px] font-bold text-slate-500 mt-2 font-mono">
  <span>0 Ideal</span>
  <span>40 Warm</span>
  <span>60 Demand</span>
  <span>100</span>
</div>
```

Replace with:
```html
<div class="flex justify-between text-[10px] font-bold text-slate-500 mt-2 font-mono">
  <span>0 Ideal</span>
  <span>40 Warm</span>
  <span>60 Demanding</span>
  <span>100 Extreme</span>
</div>
```

- [ ] **Step 2: Rename training grid header**

Find line 662:
```html
<span>Target Pace Strategy Grid</span>
```

Replace with:
```html
<span>Adjusted Paces by Zone</span>
```

- [ ] **Step 3: Verify**

1. ELS scale shows "Demanding" (not "Demand") and "Extreme" at 100
2. Grid header reads "Adjusted Paces by Zone"
3. Run `npx vitest run` — all pass

- [ ] **Step 4: Commit**

```bash
git add index.html
git commit -m "fix: clarify ELS scale labels and rename training grid header"
```

---

### Task 4: Pacing Tab — Simplify Unit Toggle Labels

**Files:**
- Modify: `index.html:677-681`

**Interfaces:** None — button text only. The `data-unit` attributes remain unchanged.

- [ ] **Step 1: Simplify metric toggle label**

Find line 677:
```html
<button type="button" data-unit="metric" class="btn-press px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-md bg-brand-accent text-brand-dark transition duration-150 shadow-sm cursor-pointer border-none">
  Metric (km)
</button>
```

Replace `Metric (km)` with `Metric`:
```html
<button type="button" data-unit="metric" class="btn-press px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-md bg-brand-accent text-brand-dark transition duration-150 shadow-sm cursor-pointer border-none">
  Metric
</button>
```

- [ ] **Step 2: Simplify imperial toggle label**

Find line 681:
```html
<button type="button" data-unit="imperial" class="btn-press px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-md text-slate-400 hover:text-slate-200 transition duration-150 cursor-pointer border border-transparent bg-transparent">
  Imperial (mi)
</button>
```

Replace `Imperial (mi)` with `Imperial`:
```html
<button type="button" data-unit="imperial" class="btn-press px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-md text-slate-400 hover:text-slate-200 transition duration-150 cursor-pointer border border-transparent bg-transparent">
  Imperial
</button>
```

- [ ] **Step 3: Verify**

1. Toggle buttons show "Metric" and "Imperial" (no parenthetical)
2. Toggle still works — paces switch between km and mile displays
3. Run `npx vitest run` — all pass

- [ ] **Step 4: Commit**

```bash
git add index.html
git commit -m "fix: simplify unit toggle labels in Pacing tab"
```

---

### Task 5: Advisory Tab — Rename Section Headers

**Files:**
- Modify: `index.html:771` (coaching header)
- Modify: `index.html:902` (track split header)

**Interfaces:** None — text only.

- [ ] **Step 1: Rename coaching advisory header**

Find line 771:
```html
<h3 class="text-xs font-black text-slate-400 uppercase tracking-widest">Coaching Advisory & Insights</h3>
```

Replace with:
```html
<h3 class="text-xs font-black text-slate-400 uppercase tracking-widest">Coaching Advice</h3>
```

- [ ] **Step 2: Rename track split calculator header**

Find line 902:
```html
<h2 class="text-xs font-black text-slate-400 uppercase tracking-widest">Dynamic Track Split & Target Multiplier</h2>
```

Replace with:
```html
<h2 class="text-xs font-black text-slate-400 uppercase tracking-widest">Track Splits</h2>
```

- [ ] **Step 3: Verify**

1. Coaching section header reads "Coaching Advice"
2. Track split section header reads "Track Splits"
3. Run `npx vitest run` — all pass

- [ ] **Step 4: Commit**

```bash
git add index.html
git commit -m "fix: simplify Advisory tab section headers"
```

---

### Task 6: Advisory Tab — Fix Label Conflicts and Button Context

**Files:**
- Modify: `index.html:913` (split distance label)
- Modify: `index.html:799` (footer text)
- Modify: `index.html:802-805` (feedback button)

**Interfaces:** None — text only.

- [ ] **Step 1: Rename split distance label**

Find line 913:
```html
<label for="split-distance-select" class="text-xs font-bold text-slate-400 uppercase tracking-wider">Interval:</label>
```

Replace with:
```html
<label for="split-distance-select" class="text-xs font-bold text-slate-400 uppercase tracking-wider">Split Distance:</label>
```

- [ ] **Step 2: Remove technical footer text**

Find lines 797-800:
```html
<span class="flex items-center gap-1.5 text-[11px]">
  <i data-lucide="shield-check" class="w-4 h-4 text-emerald-500 shrink-0"></i>
  <span>Calculations verified by VDOT regression matrices</span>
</span>
```

Delete these 3 lines entirely (the `<span>` element with its icon and text).

- [ ] **Step 3: Improve feedback button context**

Find lines 802-805:
```html
<button id="feedback-btn" class="btn-press flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/60 text-slate-300 rounded-lg font-bold text-xs transition cursor-pointer" aria-label="Rate recommendation accuracy">
  <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
  <span>Rate this</span>
</button>
```

Replace the button text content (keep tag and attributes):
```html
<button id="feedback-btn" class="btn-press flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700/60 text-slate-300 rounded-lg font-bold text-xs transition cursor-pointer" aria-label="Rate recommendation accuracy">
  <i data-lucide="message-circle" class="w-3.5 h-3.5"></i>
  <span>Rate accuracy</span>
</button>
```

- [ ] **Step 4: Verify**

1. Split distance label reads "Split Distance:" (not "Interval:")
2. Footer no longer shows "Calculations verified by VDOT regression matrices"
3. Feedback button reads "Rate accuracy" (more specific)
4. Run `npx vitest run` — all pass

- [ ] **Step 5: Commit**

```bash
git add index.html
git commit -m "fix: resolve label conflicts and improve button context in Advisory tab"
```

---

## Verification Checklist

After all tasks:

1. **Pacing tab:** Chart header has no number, no D3 badge. Description is clear. ELS scale reads "Ideal / Warm / Demanding / Extreme". Grid header is "Adjusted Paces by Zone". Toggle shows "Metric" / "Imperial".
2. **Advisory tab:** Coaching header is "Coaching Advice". Track split header is "Track Splits". Split label is "Split Distance:". No "VDOT regression matrices" text. Button says "Rate accuracy".
3. **Dynamic content:** Switch metric/imperial — chart description updates. Weather sync — coaching text updates.
4. **Tests:** `npx vitest run` — 48/48 pass
5. **No console errors:** DevTools → Console — clean

---

## Summary of All Text Changes

| Location | Before | After |
|----------|--------|-------|
| Line 632 | `3. Thermal Impact: Pace Shift Analysis` | `Thermal Impact: Pace Shift Analysis` |
| Line 634 | `D3.js Visualization` badge | *(removed)* |
| Line 638 | Technical chart description | Clear description |
| Line 645 | Technical placeholder text | Clear call to action |
| Line 662 | `Target Pace Strategy Grid` | `Adjusted Paces by Zone` |
| Line 678 | `Metric (km)` | `Metric` |
| Line 682 | `Imperial (mi)` | `Imperial` |
| Line 753 | `60 Demand` | `60 Demanding` |
| Line 754 | `100` | `100 Extreme` |
| Line 771 | `Coaching Advisory & Insights` | `Coaching Advice` |
| Lines 797-800 | `Calculations verified by VDOT regression matrices` | *(removed)* |
| Line 804 | `Rate this` | `Rate accuracy` |
| Line 902 | `Dynamic Track Split & Target Multiplier` | `Track Splits` |
| Line 913 | `Interval:` | `Split Distance:` |
| Lines 2105-2107 | Technical chart description (JS) | Clear description (JS) |
