import { describe, expect, it } from 'vitest';
import { mulberry32 } from './prng.js';

const serie = (semilla: number, n = 20) => {
  const r = mulberry32(semilla);
  return Array.from({ length: n }, () => r());
};

describe('mulberry32', () => {
  it('misma semilla, misma secuencia', () => {
    expect(serie(42)).toEqual(serie(42));
  });

  it('semillas distintas dan secuencias distintas', () => {
    expect(serie(1)).not.toEqual(serie(2));
  });

  it('valores en [0, 1)', () => {
    for (let s = 1; s <= 200; s++) for (const v of serie(s, 50)) expect(v >= 0 && v < 1).toBe(true);
  });

  it('valor conocido de la implementación estándar para la semilla 1', () => {
    expect(mulberry32(1)()).toBe(0.6270739405881613);
  });
});
