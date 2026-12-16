import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// Regression guard: index.html must load the bundled TypeScript entry point
// and must not re-introduce inline engine copies or external runtime JS CDNs.
const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(resolve(here, '..', 'index.html'), 'utf8');

describe('index.html modular shell', () => {
  it('loads the bundled TypeScript entry point', () => {
    expect(html).toContain('<script type="module" src="/src/main.ts"></script>');
  });

  it('does not depend on external runtime JS CDNs (Lucide or D3)', () => {
    expect(html).not.toContain('unpkg.com/lucide');
    expect(html).not.toContain('cdn.jsdelivr.net/npm/d3');
  });

  it('does not keep inline copies of shared engine logic', () => {
    for (const name of [
      'calculateEnvironmentalLoad',
      'getVO2Cost',
      'getVelocityFromVO2',
      'generateActions',
      'durationToFormattedTime'
    ]) {
      expect(html).not.toMatch(new RegExp(`function\\s+${name}\\s*\\(`));
    }
  });
});
