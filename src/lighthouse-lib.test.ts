import { describe, expect, it } from 'vitest';
import { CATEGORIES, formatRow, parseScores, skipNotice, TABLE_HEADER } from '../scripts/lighthouse-lib.js';

/**
 * `pnpm lighthouse` es informativo (nunca bloquea): aquí solo se prueba la forma de lo que imprime, nunca
 * un umbral de rendimiento.
 */
const report = (scores: Record<string, number | null>) => ({
  lhr: { categories: Object.fromEntries(Object.entries(scores).map(([id, score]) => [id, { id, score }])) },
});

describe('parseScores', () => {
  it('lee las cuatro categorías en 0-100 del informe de Lighthouse', () => {
    expect(parseScores(report({ performance: 0.874, accessibility: 1, 'best-practices': 0.96, seo: 0.9 }))).toEqual({
      performance: 87,
      accessibility: 100,
      'best-practices': 96,
      seo: 90,
    });
  });

  it('acepta el lhr suelto (salida JSON del CLI)', () => {
    expect(parseScores(report({ performance: 0.5, accessibility: 0.5, 'best-practices': 0.5, seo: 0.5 }).lhr)?.performance).toBe(50);
  });

  it('devuelve null con un informe vacío, roto o sin puntuación', () => {
    expect(parseScores(undefined)).toBeNull();
    expect(parseScores({})).toBeNull();
    expect(parseScores({ lhr: { categories: {} } })).toBeNull();
    expect(parseScores(report({ performance: null, accessibility: 1, 'best-practices': 1, seo: 1 }))).toBeNull();
  });
});

describe('formatRow', () => {
  it('fila Markdown con fecha ISO, comando, perfil y cuatro cifras entre 0 y 100', () => {
    const row = formatRow({
      date: new Date('2026-11-19T10:20:30.000Z'),
      command: 'pnpm lighthouse',
      formFactor: 'mobile',
      url: 'http://127.0.0.1:3200/',
      scores: { performance: 87, accessibility: 100, 'best-practices': 96, seo: 90 },
    });
    expect(row).toBe('| 2026-11-19T10:20:30.000Z | `pnpm lighthouse` | móvil | http://127.0.0.1:3200/ | 87 | 100 | 96 | 90 |');
    const cells = row.split('|').map((c) => c.trim()).filter(Boolean);
    expect(cells[0]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    const nums = cells.slice(-4).map(Number);
    expect(nums).toHaveLength(CATEGORIES.length);
    for (const n of nums) expect(n >= 0 && n <= 100, String(n)).toBe(true);
    expect(TABLE_HEADER.split('\n')[0]?.split('|').filter((c) => c.trim()).length).toBe(cells.length);
  });
});

describe('skipNotice', () => {
  it('sin Chrome o con la medición fallida: aviso por stderr y código de salida 0', () => {
    for (const reason of ['sin-chrome', 'fallo'] as const) {
      const n = skipNotice(reason, 'detalle');
      expect(n.code).toBe(0);
      expect(n.message).toMatch(/^lighthouse: /);
      expect(n.message).toContain('informativo');
      expect(n.message).toContain('detalle');
    }
    expect(skipNotice('sin-chrome').message).toContain('CHROME_PATH');
  });
});
