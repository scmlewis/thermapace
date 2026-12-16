// Shared UI helpers: collapsibles, cancelable animations, toasts, and modal focus trap.
import { formatTemperatureDual } from '../format.js';
import type { UnitSystem } from '../engine.js';

const prefersReducedMotion =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

const countUpRafIds = new Map<HTMLElement, number>();
const dewPointState = new WeakMap<HTMLElement, { rafId: number | null; currentVal: number }>();

export function animateCountUp(
  element: HTMLElement | null,
  targetValue: number,
  duration: number,
  decimals: number
): void {
  if (!element || !Number.isFinite(targetValue)) return;
  const finalText = targetValue.toFixed(decimals);
  if (prefersReducedMotion.matches || typeof requestAnimationFrame === 'undefined') {
    element.textContent = finalText;
    return;
  }
  const existing = countUpRafIds.get(element);
  if (existing) cancelAnimationFrame(existing);
  const parsed = parseFloat(element.textContent || '');
  const startValue = Number.isFinite(parsed) ? parsed : 0;
  const startTime = performance.now();

  function update(currentTime: number): void {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = startValue + (targetValue - startValue) * eased;
    element!.textContent = current.toFixed(decimals);
    if (progress < 1) {
      countUpRafIds.set(element!, requestAnimationFrame(update));
    } else {
      element!.textContent = finalText;
      countUpRafIds.delete(element!);
    }
  }
  countUpRafIds.set(element, requestAnimationFrame(update));
}

// Cancelable dew point tween that animates from the last displayed value (never restarts from 0).
export function animateDewPoint(
  element: HTMLElement | null,
  targetC: number,
  unit: UnitSystem,
  duration: number = 180
): void {
  if (!element || !Number.isFinite(targetC)) return;
  const prev = dewPointState.get(element);
  if (prev?.rafId != null) cancelAnimationFrame(prev.rafId);

  if (prefersReducedMotion.matches || typeof requestAnimationFrame === 'undefined' || !prev) {
    element.textContent = formatTemperatureDual(targetC, unit, 1);
    dewPointState.set(element, { rafId: null, currentVal: targetC });
    return;
  }

  const startVal = prev.currentVal;
  const startTime = performance.now();

  function step(now: number): void {
    const progress = Math.min((now - startTime) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = startVal + (targetC - startVal) * eased;
    element!.textContent = formatTemperatureDual(current, unit, 1);
    if (progress < 1) {
      const rafId = requestAnimationFrame(step);
      dewPointState.set(element!, { rafId, currentVal: current });
    } else {
      element!.textContent = formatTemperatureDual(targetC, unit, 1);
      dewPointState.set(element!, { rafId: null, currentVal: targetC });
    }
  }

  const rafId = requestAnimationFrame(step);
  dewPointState.set(element, { rafId, currentVal: startVal });
}

export function toggleCollapsible(
  panel: HTMLElement | null,
  chevron: HTMLElement | null,
  show: boolean
): void {
  if (!panel) return;
  if (show) {
    panel.classList.remove('hidden');
    void panel.offsetHeight;
    const height = panel.scrollHeight;
    panel.classList.remove('collapsed');
    panel.classList.add('expanded');
    panel.style.maxHeight = `${height}px`;
    if (chevron) chevron.style.transform = 'rotate(180deg)';
    const onEnd = (): void => {
      if (panel.classList.contains('expanded')) {
        panel.style.maxHeight = 'none';
      }
      panel.removeEventListener('transitionend', onEnd);
    };
    panel.addEventListener('transitionend', onEnd);
  } else {
    panel.style.maxHeight = `${panel.scrollHeight}px`;
    void panel.offsetHeight;
    panel.classList.remove('expanded');
    panel.classList.add('collapsed');
    panel.style.maxHeight = '0px';
    if (chevron) chevron.style.transform = 'rotate(0deg)';
    const onEnd = (): void => {
      if (panel.classList.contains('collapsed')) {
        panel.classList.add('hidden');
      }
      panel.removeEventListener('transitionend', onEnd);
    };
    panel.addEventListener('transitionend', onEnd);
  }
}

let toastTimeout: ReturnType<typeof setTimeout> | null = null;

export interface ToastOptions {
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

export function showToast(message: string, options: ToastOptions = {}): void {
  const container = document.getElementById('toast-container');
  if (!container) return;

  if (toastTimeout) {
    clearTimeout(toastTimeout);
    toastTimeout = null;
  }

  const { actionLabel, onAction, durationMs = 4500 } = options;
  container.innerHTML = '';

  const toast = document.createElement('div');
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.className =
    'toast-enter fixed bottom-24 left-1/2 z-[120] flex items-center gap-3 px-4 py-2.5 rounded-xl bg-slate-900/95 border border-slate-700/80 text-slate-100 text-xs font-semibold shadow-2xl backdrop-blur-md max-w-[92vw]';

  const textSpan = document.createElement('span');
  textSpan.textContent = message;
  toast.appendChild(textSpan);

  if (actionLabel && onAction) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = actionLabel;
    btn.className =
      'px-2.5 py-1 rounded-md bg-brand-accent text-brand-dark font-black text-xs cursor-pointer hover:bg-brand-accentHover transition shrink-0';
    btn.addEventListener('click', () => {
      onAction();
      container.innerHTML = '';
      if (toastTimeout) clearTimeout(toastTimeout);
    });
    toast.appendChild(btn);
  }

  container.appendChild(toast);

  if (durationMs > 0) {
    toastTimeout = setTimeout(() => {
      container.innerHTML = '';
    }, durationMs);
  }
}

export function trapFocusInModal(modal: HTMLElement, onEscape: () => void): () => void {
  const focusableSelector =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function handleKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      onEscape();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusables = Array.from(modal.querySelectorAll<HTMLElement>(focusableSelector)).filter(
      el => el.offsetParent !== null
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  document.addEventListener('keydown', handleKeydown);
  return () => document.removeEventListener('keydown', handleKeydown);
}
