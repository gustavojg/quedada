import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nextOpen } from './nav-state';

describe('nextOpen', () => {
  it('Escape cierra el menú', () => {
    expect(nextOpen(true, 'Escape')).toBe(false);
    expect(nextOpen(false, 'Escape')).toBe(false);
  });

  it('cualquier otra tecla deja el estado igual', () => {
    expect(nextOpen(true, 'Tab')).toBe(true);
    expect(nextOpen(true, 'Enter')).toBe(true);
    expect(nextOpen(false, 'Enter')).toBe(false);
  });

  it('Nav.tsx usa nextOpen en un onKeyDown', () => {
    const src = readFileSync(join(process.cwd(), 'src/ui/Nav.tsx'), 'utf8');
    expect(src).toMatch(/import\s*\{[^}]*\bnextOpen\b[^}]*\}\s*from\s*'\.\/nav-state'/);
    expect(src).toContain('onKeyDown');
  });
});
