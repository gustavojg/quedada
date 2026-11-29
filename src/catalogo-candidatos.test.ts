import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ruta = resolve(raiz, 'docs/catalog-candidates.md');
const leer = () => readFileSync(ruta, 'utf8');

const filas = () =>
  leer()
    .split('\n')
    .filter((l) => /^\|\s*c\d+\s*\|/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));

describe('docs/catalog-candidates.md', () => {
  it('existe', () => {
    expect(existsSync(ruta)).toBe(true);
  });

  it('tiene la cabecera y exactamente 50 filas de 5 columnas', () => {
    expect(leer()).toMatch(/\|\s*id\s*\|\s*nombre\s*\|\s*tipo\s*\|\s*zona\s*\|\s*estado\s*\|/);
    const f = filas();
    expect(f).toHaveLength(50);
    for (const c of f) {
      expect(c).toHaveLength(5);
      for (const v of c) expect(v).not.toBe('');
    }
  });

  it('id y nombre únicos', () => {
    const f = filas();
    expect(new Set(f.map((c) => c[0])).size).toBe(50);
    expect(new Set(f.map((c) => c[1].toLowerCase())).size).toBe(50);
  });

  it('tipo válido y exactamente 9 plan_tipo', () => {
    const f = filas();
    for (const c of f) expect(['web_oficial', 'plan_tipo', 'plan_casa']).toContain(c[2]);
    expect(f.filter((c) => c[2] === 'plan_tipo')).toHaveLength(9);
  });

  it('estado es «no verificado» en todas las filas', () => {
    for (const c of filas()) expect(c[4]).toBe('no verificado');
  });

  it('no se cuela ningún dato sin verificar', () => {
    for (const l of leer().split('\n')) {
      expect(l, l).not.toMatch(/http/i);
      expect(l, l).not.toContain('€');
      expect(l, l).not.toContain('revisado_el');
      expect(l, l).not.toMatch(/\d{1,2}[:h]\d{2}/);
    }
  });

  it('declara que no están verificados y cita research §6', () => {
    const t = leer();
    expect(t).toMatch(/no están verificados/i);
    expect(t).toMatch(/docs\/research\.md.*§6/);
  });
});
