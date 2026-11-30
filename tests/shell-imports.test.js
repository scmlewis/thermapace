import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import * as engine from '../src/engine.js';
import * as format from '../src/format.js';

// Regression guard: the page's module script must import every shared
// function it uses. A missing import only fails at runtime in the browser,
// so unit tests alone do not catch it.
const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(resolve(here, '..', 'index.html'), 'utf8');
const moduleScript = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];

const importedNames = new Set(
  [...moduleScript.matchAll(/import\s*\{([^}]*)\}\s*from/g)]
    .flatMap(m => m[1].split(',').map(s => s.trim()).filter(Boolean))
);
// Strip import statements so their own names don't count as "usage".
const body = moduleScript.replace(/import\s*\{[^}]*\}\s*from\s*'[^']*';/g, '');

describe('index.html module imports', () => {
  const shared = [...Object.keys(engine), ...Object.keys(format)];

  it('loads the shared modules as an ES module', () => {
    expect(moduleScript.length).toBeGreaterThan(0);
    expect(html).toContain("from './src/engine.js'");
    expect(html).toContain("from './src/format.js'");
  });

  it('imports every shared export that the page uses', () => {
    const used = shared.filter(name => new RegExp(`(?<![.\\w])${name}\\b`).test(body));
    const missing = used.filter(name => !importedNames.has(name));
    expect(missing).toEqual([]);
  });

  it('does not keep inline copies of shared logic', () => {
    for (const name of ['calculateEnvironmentalLoad', 'getVO2Cost', 'getVelocityFromVO2', 'generateActions', 'durationToFormattedTime']) {
      expect(body).not.toMatch(new RegExp(`function\\s+${name}\\s*\\(`));
    }
  });
});
