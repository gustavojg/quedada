import { describe, expect, it } from 'vitest';
import { umbral } from './umbral.js';

describe('umbral', () => {
  it('en la ronda 1 vale 9 para cualquier terquedad', () => {
    for (let t = 1; t <= 5; t++) expect(umbral(1, t)).toBe(9);
  });

  it('con terquedad alta baja más despacio', () => {
    for (let r = 1; r <= 6; r++) expect(umbral(r, 5)).toBeGreaterThanOrEqual(umbral(r, 1));
  });

  it('decrece con la ronda y nunca baja de 3', () => {
    for (let t = 1; t <= 5; t++)
      for (let r = 1; r <= 12; r++) {
        expect(umbral(r, t)).toBeGreaterThanOrEqual(3);
        expect(umbral(r + 1, t)).toBeLessThanOrEqual(umbral(r, t));
      }
  });

  it('valores exactos', () => {
    expect(umbral(3, 1)).toBe(4);
    expect(umbral(3, 5)).toBe(8);
    expect(umbral(6, 1)).toBe(3);
  });
});
