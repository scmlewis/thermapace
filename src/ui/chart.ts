// Zero-dependency, responsive, accessible SVG Pace Shift Bar Chart.
// Replaces the ~280 KB external D3.js CDN bundle with a lightweight native SVG renderer.
import type { ComputedZone, UnitSystem } from '../engine.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const VIEW_WIDTH = 520;
const VIEW_HEIGHT = 340;
const MARGIN = { top: 28, right: 16, bottom: 34, left: 46 };
const PLOT_W = VIEW_WIDTH - MARGIN.left - MARGIN.right;
const PLOT_H = VIEW_HEIGHT - MARGIN.top - MARGIN.bottom;

let tooltipEl: HTMLDivElement | null = null;

function ensureTooltip(): HTMLDivElement {
  if (tooltipEl && document.body.contains(tooltipEl)) return tooltipEl;
  const existing = document.getElementById('chart-tooltip') as HTMLDivElement | null;
  if (existing) {
    tooltipEl = existing;
    return tooltipEl;
  }
  const el = document.createElement('div');
  el.id = 'chart-tooltip';
  el.className = 'chart-tooltip';
  el.setAttribute('role', 'tooltip');
  document.body.appendChild(el);
  tooltipEl = el;
  return el;
}

function hideTooltip(): void {
  if (tooltipEl) tooltipEl.style.visibility = 'hidden';
}

function showTooltip(html: string, clientX: number, clientY: number): void {
  const tip = ensureTooltip();
  tip.innerHTML = html;
  tip.style.visibility = 'visible';
  const left = Math.min(window.innerWidth - 190, Math.max(8, clientX + 12));
  const top = Math.max(8, clientY - 48);
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

export function renderPaceShiftChart(
  zones: ComputedZone[] | null,
  unit: UnitSystem
): void {
  const placeholder = document.getElementById('chart-placeholder');
  const chartDiv = document.getElementById('pace-shift-chart');
  if (!chartDiv) return;

  if (!zones || zones.length === 0) {
    if (placeholder) placeholder.classList.remove('hidden');
    chartDiv.classList.add('hidden');
    chartDiv.innerHTML = '';
    hideTooltip();
    return;
  }

  if (placeholder) placeholder.classList.add('hidden');
  chartDiv.classList.remove('hidden');

  const isMetric = unit === 'metric';
  const conversion = isMetric ? 1.0 : 1.609344;
  const unitLabel = isMetric ? 's/km' : 's/mi';

  const data = zones.map(z => ({
    name: z.def.shortName,
    fullName: z.def.fullName,
    shift: Math.max(0, Math.round((z.adjAvg - z.baseAvg) * conversion)),
    color: z.def.color
  }));

  const maxShift = Math.max(...data.map(d => d.shift), 0);
  const yMax = Math.max(15, Math.ceil(maxShift / 5) * 5 + 5);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(f => Math.round(yMax * f));

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`);
  svg.setAttribute('class', 'w-full h-auto block select-none');
  svg.setAttribute('role', 'img');
  svg.setAttribute(
    'aria-label',
    `Thermal pace shift bar chart in ${unitLabel}: ` +
      data.map(d => `${d.fullName} +${d.shift}${unitLabel}`).join(', ')
  );

  const g = document.createElementNS(SVG_NS, 'g');
  g.setAttribute('transform', `translate(${MARGIN.left},${MARGIN.top})`);
  svg.appendChild(g);

  // Horizontal gridlines & Y-axis labels
  yTicks.forEach(tick => {
    const yPos = PLOT_H - (tick / yMax) * PLOT_H;

    const line = document.createElementNS(SVG_NS, 'line');
    line.setAttribute('x1', '0');
    line.setAttribute('x2', String(PLOT_W));
    line.setAttribute('y1', String(yPos));
    line.setAttribute('y2', String(yPos));
    line.setAttribute('stroke', tick === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.06)');
    line.setAttribute('stroke-width', '1');
    g.appendChild(line);

    const label = document.createElementNS(SVG_NS, 'text');
    label.setAttribute('x', '-10');
    label.setAttribute('y', String(yPos + 4));
    label.setAttribute('text-anchor', 'end');
    label.setAttribute('fill', '#71717a');
    label.setAttribute('font-size', '11');
    label.setAttribute('font-family', 'JetBrains Mono, monospace');
    label.setAttribute('font-weight', '500');
    label.textContent = `${tick}s`;
    g.appendChild(label);
  });

  // Y-axis vertical rule
  const yAxisLine = document.createElementNS(SVG_NS, 'line');
  yAxisLine.setAttribute('x1', '0');
  yAxisLine.setAttribute('x2', '0');
  yAxisLine.setAttribute('y1', '0');
  yAxisLine.setAttribute('y2', String(PLOT_H));
  yAxisLine.setAttribute('stroke', 'rgba(255,255,255,0.12)');
  g.appendChild(yAxisLine);

  // Bars & X-axis labels
  const slotW = PLOT_W / data.length;
  const barW = Math.min(54, slotW * 0.56);

  data.forEach((d, idx) => {
    const xCenter = slotW * idx + slotW / 2;
    const xPos = xCenter - barW / 2;
    const barH = d.shift > 0 ? Math.max(3, (d.shift / yMax) * PLOT_H) : 0;
    const yPos = PLOT_H - barH;

    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', String(xPos));
    rect.setAttribute('y', String(yPos));
    rect.setAttribute('width', String(barW));
    rect.setAttribute('height', String(barH));
    rect.setAttribute('rx', '5');
    rect.setAttribute('fill', d.color);
    rect.setAttribute('class', 'chart-bar-rect cursor-pointer focus:outline-none');
    rect.setAttribute('tabindex', '0');
    rect.setAttribute('role', 'graphics-symbol');
    rect.setAttribute(
      'aria-label',
      `${d.fullName} Zone: ${d.shift > 0 ? `+${d.shift} ${unitLabel}` : 'Ideal (no pace shift)'}`
    );

    const tipHtml = `
      <div class="font-bold text-white">${d.fullName} Zone</div>
      <div class="text-orange-400 mt-0.5">${
        d.shift > 0 ? `Pace Shift: +${d.shift} ${unitLabel}` : 'Ideal — no thermal penalty'
      }</div>
    `;

    rect.addEventListener('mouseenter', (e: MouseEvent) => {
      rect.style.opacity = '0.85';
      showTooltip(tipHtml, e.clientX, e.clientY);
    });
    rect.addEventListener('mousemove', (e: MouseEvent) => {
      showTooltip(tipHtml, e.clientX, e.clientY);
    });
    rect.addEventListener('mouseleave', () => {
      rect.style.opacity = '1';
      hideTooltip();
    });
    rect.addEventListener('focus', () => {
      rect.style.opacity = '0.85';
      const box = rect.getBoundingClientRect();
      showTooltip(tipHtml, box.left + box.width / 2, box.top);
    });
    rect.addEventListener('blur', () => {
      rect.style.opacity = '1';
      hideTooltip();
    });
    g.appendChild(rect);

    // Value label above bar
    const valLabel = document.createElementNS(SVG_NS, 'text');
    valLabel.setAttribute('x', String(xCenter));
    valLabel.setAttribute('y', String(Math.max(10, yPos - 8)));
    valLabel.setAttribute('text-anchor', 'middle');
    valLabel.setAttribute('fill', d.color);
    valLabel.setAttribute('font-size', '11');
    valLabel.setAttribute('font-family', 'JetBrains Mono, monospace');
    valLabel.setAttribute('font-weight', '700');
    valLabel.setAttribute('class', 'chart-bar-label');
    valLabel.textContent = d.shift > 0 ? `+${d.shift}s` : 'Ideal';
    g.appendChild(valLabel);

    // X-axis label
    const xLabel = document.createElementNS(SVG_NS, 'text');
    xLabel.setAttribute('x', String(xCenter));
    xLabel.setAttribute('y', String(PLOT_H + 20));
    xLabel.setAttribute('text-anchor', 'middle');
    xLabel.setAttribute('fill', '#a1a1aa');
    xLabel.setAttribute('font-size', '11');
    xLabel.setAttribute('font-family', 'Barlow Condensed, Barlow, sans-serif');
    xLabel.setAttribute('font-size', '13');
    xLabel.setAttribute('font-weight', '700');
    xLabel.textContent = d.name;
    g.appendChild(xLabel);
  });

  chartDiv.innerHTML = '';
  chartDiv.appendChild(svg);
}
