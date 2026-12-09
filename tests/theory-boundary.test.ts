import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>('../src/theory/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('theory module boundary', () => {
  it('imports nothing from outside src/theory, so it can be shared by other apps', () => {
    const files = Object.entries(sources);
    expect(files.length).toBeGreaterThan(0);
    for (const [file, source] of files) {
      for (const [, specifier] of source.matchAll(/from\s+'([^']+)'/g)) {
        expect(specifier.startsWith('./'), `${file} imports ${specifier}`).toBe(true);
      }
    }
  });
});
