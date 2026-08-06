---
target: app layout and info density
total_score: 30
max_score: 40
na_heuristics: 
p0_count: 1
p1_count: 2
timestamp: 2026-08-06T04-45-10Z
slug: app-layout-and-info-density
---
# ThermaPace VDOT — Critique Report

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | **4** | Real-time recalc, animated counters, weather sync status |
| 2 | Match Between System and Real World | **3** | Runner terminology correct; ELS and coaching jargon need inline definitions |
| 3 | User Control and Freedom | **2** | No undo/reset for sliders, no scenario comparison |
| 4 | Consistency and Standards | **3** | Toggle groups use slightly different active states; duplicate class attrs |
| 5 | Error Prevention | **3** | Slider clamping good; no confirmation before localStorage overwrite |
| 6 | Recognition Rather Than Recall | **4** | All inputs visible, state persists, dual-unit distance helper |
| 7 | Flexibility and Efficiency of Use | **3** | GPS sync efficient; no keyboard shortcuts, no multi-scenario |
| 8 | Aesthetic and Minimalist Design | **3** | Clear hierarchy but dense; 6+ color accents create visual noise |
| 9 | Error Recovery | **3** | Weather errors clear but no retry affordance |
| 10 | Help and Documentation | **2** | About modal behind info icon; no tooltips on VDOT/ELS/WBGT |
| **Total** | | **30/40** | **Good** |

## Design Specificity Verdict

Partially authored — leans category-interchangeable. Dark premium dashboard with cyan accents is a common athletic/fitness pattern. What saves it: semantic color system tied to thermal severity, TP monogram, thermal-specific indicators (ELS, dew point), severity-escalating coaching text. What's interchangeable: card-based dark dashboard, three-tab calculator flow, geometric sans + mono typography.

## What's Working

1. Semantic color system (emerald → cyan → amber → orange → rose) creates instant severity understanding
2. Progressive disclosure: collapsed presets, details/summary for "Why?", smart Coach tab landing
3. Real-time responsiveness: rAF-throttled recalc with animated number updates

## Priority Issues

### P0: No reset or scenario comparison
Users comparing weather conditions have no way to reset inputs or save multiple scenarios. Fix: Add "Reset to defaults" button and consider "Compare" mode.

### P1: Wind display doesn't update on weather sync
Wind display only updates on direct slider input, not when weather sync/GPS sets wind speed. Fix: Update display in weather search and GPS callbacks.

### P1: Heat tolerance buttons inconsistent
Duplicate class attributes on Low button. Active/inactive pattern doesn't match other toggles. Fix: Standardize to same toggle pattern.

### P2: Weather panel too dense
4 sliders + 3 heat tolerance buttons + search + GPS + presets = 7+ controls. Fix: Group sliders into collapsible "Advanced Weather" section.

### P2: Coach tab stacks 4+ sections
No clear focal path across Environmental Load, Coaching Advice, Recommendations, Forecast, Track Splits. Fix: Make ONE section dominant per viewport.

## Persona Red Flags

### Alex (Power User)
- No keyboard shortcuts for toggling units or switching tabs
- Split calculator buried below 4+ sections
- No multi-scenario comparison or export
- Unit toggles locked to Pacing tab

### Jordan (First-Timer)
- VDOT concept unexplained until About modal
- "Environmental Load Score" has no tooltip
- Coaching text uses undefined technical terms
- No onboarding flow

### Casey (Mobile User)
- Bottom nav could obscure content on short screens
- Heat tolerance buttons smaller than 44px touch target
- Split calculator requires extensive scrolling
- Weather presets collapsed by default

## Minor Observations

1. prefers-reduced-motion support is comprehensive
2. Print stylesheet is functional for race day
3. localStorage persistence with debounced saves is well-engineered
4. Feedback loop with pattern detection is sophisticated
5. Dual-unit distance helper reduces cognitive load

## Questions to Consider

1. Should VDOT score be more prominent on first load?
2. Is the three-tab structure optimal? Pacing and Coach overlap.
3. Should there be a quick-start guide instead of relying on About modal?
4. How should edge cases (very low/high VDOT) be handled differently?
5. Should the hourly forecast be more prominent for race-day planning?
6. Is the 6-color accent system too noisy for quick scans?
