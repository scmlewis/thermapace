# Setup Page Layout Restructure — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Merge the two separate performance cards (input + VDOT results) into a single card, so the input→feedback loop is within one visual container.

**Architecture:** Move the VDOT score and predicted race times from Card 2 into Card 1's body, then delete the empty Card 2 wrapper. One HTML edit in `index.html`. No JS changes, no new files, no test changes.

**Tech Stack:** Vanilla JS, Tailwind CSS 4, Lucide Icons

## Global Constraints

- All changes in `C:\Github\(Web app)\thermapace\index.html`
- No new files created
- No test modifications (tests cover engine logic, not DOM layout)
- Preserve existing Tailwind class conventions
- Preserve all element IDs (JS references them for updates)

## Context

**Current layout (left panel = 2 cards):**
```
<section>                          ← line 353
  <div class="card-premium">       ← line 356, CARD 1: Performance Input
    <h2>Race Performance</h2>
    [distance presets]
    [custom distance]
    [time inputs]
  </div>                           ← line 413, END CARD 1

  <div class="card-premium">       ← line 416, CARD 2: VDOT Results
    [VDOT circle + profile]
    [predicted race times]
  </div>                           ← line 467, END CARD 2
</section>                         ← line 468
```

**Target layout (left panel = 1 card):**
```
<section>                          ← line 353
  <div class="card-premium">       ← line 356, SINGLE CARD
    <h2>Race Performance</h2>
    [distance presets]
    [custom distance]
    [time inputs]
    ─────────────────────────────
    [VDOT circle + profile]        ← moved from Card 2
    [predicted race times]         ← moved from Card 2
  </div>                           ← merged
</section>                         ← line 468
```

---

### Task 1: Merge VDOT Content into Performance Card

**Files:**
- Modify: `index.html:412-467` (replace Card 2 wrapper with its inner content, placed inside Card 1)

**Interfaces:**
- Consumes: Card 1 body (lines 364-412), Card 2 content (lines 418-465)
- Produces: Single merged card with all performance content

- [ ] **Step 1: Read the current state of lines 410-470**

Confirm the exact HTML to replace. The structure should be:

```
line 411:           </div>          ← closes time entry grid
line 412:         </div>            ← closes Card 1 body (flex flex-col gap-5)
line 413:       </div>              ← closes Card 1 (card-premium)
line 414:
line 415:       <!-- Box 3: VDOT Scoring & equivalents -->
line 416:       <div class="card-premium ...">  ← Card 2 opens
...
line 467:       </div>              ← Card 2 closes
line 468:     </section>            ← section closes
```

- [ ] **Step 2: Replace lines 412-467 with merged content**

The edit replaces everything from Card 1's closing `</div>` (body) through Card 2's closing `</div>` with:

1. A horizontal rule separator (to visually divide inputs from results)
2. The VDOT content (moved from Card 2, no wrapper div)
3. The predicted race times (moved from Card 2, no wrapper div)
4. Card 1's closing `</div>` (body)
5. Card 1's closing `</div>` (card-premium)

**Exact replacement:**

Find this block (lines 412-467):
```html
          </div>
        </div>

        <!-- Box 3: VDOT Scoring & equivalents -->
        <div class="card-premium bg-brand-panel border border-slate-800/80 rounded-xl p-5 sm:p-6 shadow-xl transition-all duration-300 hover:border-slate-700/50 flex flex-col gap-6">
          
          <!-- Large VDOT Score & Percentile Badge -->
          <div class="flex flex-col sm:flex-row items-center gap-5 bg-slate-900/40 border border-slate-800/60 rounded-xl p-5 shadow-inner">
            <div class="relative flex items-center justify-center w-24 h-24 bg-gradient-to-tr from-brand-accent to-blue-600 rounded-full shadow-lg shrink-0 shadow-brand-accent/20" id="vdot-circle">
              <div class="absolute inset-1.5 bg-brand-panel rounded-full flex flex-col items-center justify-center text-center">
                <span class="text-3xl font-black text-brand-accent font-mono tracking-tighter" id="vdot-score">--</span>
                <span class="text-[10px] font-bold text-slate-400 tracking-wider uppercase -mt-1">VDOT</span>
              </div>
            </div>
            <div class="text-center sm:text-left flex-1">
              <div class="flex flex-col sm:flex-row sm:items-center gap-2 mb-1.5 justify-center sm:justify-start">
                <h2 class="text-lg font-black text-white tracking-tight">Physiological Profile</h2>
                <span class="inline-block px-2.5 py-0.5 bg-brand-accent/10 text-brand-accent text-xs font-bold rounded-full border border-brand-accent/20 self-center uppercase font-mono" id="runner-level">Uncalculated</span>
              </div>
              <p class="text-xs text-slate-300 font-medium leading-relaxed" id="vdot-description">
                Enter a race distance and duration to calculate your VDOT level. Your VDOT score represents your functional oxygen uptake capability ($VO_2$ Max) adjusted for running economy.
              </p>
            </div>
          </div>

          <!-- Equivalent Performances Panel -->
          <div>
            <h3 class="text-xs font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
              <i data-lucide="award" class="w-4 h-4 text-brand-accent"></i>
              <span>Predicted Race Times</span>
            </h3>
            <div class="grid grid-cols-2 gap-2.5">
              <div class="bg-slate-900/40 border border-slate-800/80 rounded-xl p-3.5 transition duration-200 hover:border-slate-700/30 hover:bg-slate-900/60 shadow-inner">
                <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">5K</span>
                <span class="block text-sm font-extrabold font-mono text-white mt-0.5" id="equiv-5k">--:--</span>
                <span class="block text-[10px] font-bold text-brand-amberAccent mt-0.5 font-mono" id="equiv-5k-weather">Adj: --</span>
              </div>
              <div class="bg-slate-900/40 border border-slate-800/80 rounded-xl p-3.5 transition duration-200 hover:border-slate-700/30 hover:bg-slate-900/60 shadow-inner">
                <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">10K</span>
                <span class="block text-sm font-extrabold font-mono text-white mt-0.5" id="equiv-10k">--:--</span>
                <span class="block text-[10px] font-bold text-brand-amberAccent mt-0.5 font-mono" id="equiv-10k-weather">Adj: --</span>
              </div>
              <div class="bg-slate-900/40 border border-slate-800/80 rounded-xl p-3.5 transition duration-200 hover:border-slate-700/30 hover:bg-slate-900/60 shadow-inner">
                <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Half Marathon</span>
                <span class="block text-sm font-extrabold font-mono text-white mt-0.5" id="equiv-half">--:--</span>
                <span class="block text-[10px] font-bold text-brand-amberAccent mt-0.5 font-mono" id="equiv-half-weather">Adj: --</span>
              </div>
              <div class="bg-slate-900/40 border border-slate-800/80 rounded-xl p-3.5 transition duration-200 hover:border-slate-700/30 hover:bg-slate-900/60 shadow-inner">
                <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Full Marathon</span>
                <span class="block text-sm font-extrabold font-mono text-white mt-0.5" id="equiv-full">--:--</span>
                <span class="block text-[10px] font-bold text-brand-amberAccent mt-0.5 font-mono" id="equiv-full-weather">Adj: --</span>
              </div>
            </div>
          </div>

        </div>
```

Replace with:
```html
          </div>

          <!-- VDOT Score & Profile (merged from separate card) -->
          <div class="border-t border-slate-800/60 pt-5 mt-1">
            <div class="flex flex-col sm:flex-row items-center gap-5 bg-slate-900/40 border border-slate-800/60 rounded-xl p-5 shadow-inner">
              <div class="relative flex items-center justify-center w-24 h-24 bg-gradient-to-tr from-brand-accent to-blue-600 rounded-full shadow-lg shrink-0 shadow-brand-accent/20" id="vdot-circle">
                <div class="absolute inset-1.5 bg-brand-panel rounded-full flex flex-col items-center justify-center text-center">
                  <span class="text-3xl font-black text-brand-accent font-mono tracking-tighter" id="vdot-score">--</span>
                  <span class="text-[10px] font-bold text-slate-400 tracking-wider uppercase -mt-1">VDOT</span>
                </div>
              </div>
              <div class="text-center sm:text-left flex-1">
                <div class="flex flex-col sm:flex-row sm:items-center gap-2 mb-1.5 justify-center sm:justify-start">
                  <h2 class="text-lg font-black text-white tracking-tight">Physiological Profile</h2>
                  <span class="inline-block px-2.5 py-0.5 bg-brand-accent/10 text-brand-accent text-xs font-bold rounded-full border border-brand-accent/20 self-center uppercase font-mono" id="runner-level">Uncalculated</span>
                </div>
                <p class="text-xs text-slate-300 font-medium leading-relaxed" id="vdot-description">
                  Enter a race distance and duration to calculate your VDOT level. Your VDOT score represents your functional oxygen uptake capability ($VO_2$ Max) adjusted for running economy.
                </p>
              </div>
            </div>
          </div>

          <!-- Predicted Race Times (merged from separate card) -->
          <div>
            <h3 class="text-xs font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
              <i data-lucide="award" class="w-4 h-4 text-brand-accent"></i>
              <span>Predicted Race Times</span>
            </h3>
            <div class="grid grid-cols-2 gap-2.5">
              <div class="bg-slate-900/40 border border-slate-800/80 rounded-xl p-3.5 transition duration-200 hover:border-slate-700/30 hover:bg-slate-900/60 shadow-inner">
                <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">5K</span>
                <span class="block text-sm font-extrabold font-mono text-white mt-0.5" id="equiv-5k">--:--</span>
                <span class="block text-[10px] font-bold text-brand-amberAccent mt-0.5 font-mono" id="equiv-5k-weather">Adj: --</span>
              </div>
              <div class="bg-slate-900/40 border border-slate-800/80 rounded-xl p-3.5 transition duration-200 hover:border-slate-700/30 hover:bg-slate-900/60 shadow-inner">
                <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">10K</span>
                <span class="block text-sm font-extrabold font-mono text-white mt-0.5" id="equiv-10k">--:--</span>
                <span class="block text-[10px] font-bold text-brand-amberAccent mt-0.5 font-mono" id="equiv-10k-weather">Adj: --</span>
              </div>
              <div class="bg-slate-900/40 border border-slate-800/80 rounded-xl p-3.5 transition duration-200 hover:border-slate-700/30 hover:bg-slate-900/60 shadow-inner">
                <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Half Marathon</span>
                <span class="block text-sm font-extrabold font-mono text-white mt-0.5" id="equiv-half">--:--</span>
                <span class="block text-[10px] font-bold text-brand-amberAccent mt-0.5 font-mono" id="equiv-half-weather">Adj: --</span>
              </div>
              <div class="bg-slate-900/40 border border-slate-800/80 rounded-xl p-3.5 transition duration-200 hover:border-slate-700/30 hover:bg-slate-900/60 shadow-inner">
                <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">Full Marathon</span>
                <span class="block text-sm font-extrabold font-mono text-white mt-0.5" id="equiv-full">--:--</span>
                <span class="block text-[10px] font-bold text-brand-amberAccent mt-0.5 font-mono" id="equiv-full-weather">Adj: --</span>
              </div>
            </div>
          </div>

        </div>
```

Key changes:
- **Removed:** Card 2's opening `<div class="card-premium ...">` wrapper
- **Removed:** Card 2's comment `<!-- Box 3: VDOT Scoring & equivalents -->`
- **Added:** `<div class="border-t border-slate-800/60 pt-5 mt-1">` wrapper around VDOT score section for visual separation from inputs
- **Preserved:** All element IDs (`vdot-circle`, `vdot-score`, `runner-level`, `vdot-description`, `equiv-5k`, etc.)
- **Preserved:** Card 1's closing `</div>` (body) and `</div>` (card-premium) at the end

- [ ] **Step 3: Verify structure**

After the edit, confirm:
1. Only ONE `<div class="card-premium ...">` exists in the left section
2. The VDOT circle, profile text, and predicted times are INSIDE that single card
3. The `</section>` tag still closes after the single card
4. No orphaned `</div>` tags

Quick check: count `<div` and `</div>` in the left section (lines 353-468 area) — they should balance.

- [ ] **Step 4: Run tests**

```bash
npx vitest run
```

Expected: All 48 tests pass (no JS changes).

- [ ] **Step 5: Visual verification**

Run `npm run dev` and check:
1. **Desktop (lg+):** Left side has ONE tall card with inputs at top, VDOT score + predictions at bottom, separated by a subtle border line
2. **Mobile:** Single scrollable card — inputs → VDOT → predictions, no card gap in the middle
3. **VDOT calculation:** Enter 5K in 20:00 — VDOT score, runner level, and predicted times all update within the same card
4. **Weather-adjusted times:** Set weather — "Adj:" values in predicted times update correctly

- [ ] **Step 6: Commit**

```bash
git add index.html
git commit -m "refactor: merge performance input and VDOT results into single card"
```

---

## Verification Checklist

After the edit:

1. **Structure:** One card on the left, one card on the right (not two on the left)
2. **VDOT calculation:** Enter 5K in 20:00 — score shows ~37.8, runner level shows "Intermediate / Recreational"
3. **Predicted times:** Show valid times after VDOT calculation
4. **Weather adjustment:** Set temperature/humidity — "Adj:" values update
5. **Responsive:** Desktop shows 2-column, mobile shows 1-column stack
6. **Tests:** `npx vitest run` — 48/48 pass
7. **No console errors:** DevTools → Console — clean
