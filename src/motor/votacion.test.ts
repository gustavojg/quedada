import { describe, expect, it } from 'vitest';
import { votar } from './votacion.js';

const c = (id: string, puntuaciones: number[], coste_pp = 10, vetada = false) => ({ id, puntuaciones, vetada, coste_pp });

describe('votar', () => {
  it('gana la mayor puntuación mínima aunque otra tenga más suma', () => {
    const r = votar([c('a', [10, 10, 2]), c('b', [6, 6, 6])]);
    expect(r).toMatchObject({ id: 'b', minima: 6 });
  });

  it('desempata por mayor suma', () => {
    expect(votar([c('a', [5, 6]), c('b', [5, 9])])?.id).toBe('b');
  });

  it('luego por menor coste', () => {
    expect(votar([c('a', [5, 7], 12), c('b', [5, 7], 8)])?.id).toBe('b');
  });

  it('luego por menor id', () => {
    expect(votar([c('p2', [5, 7]), c('p10', [5, 7]), c('p3', [5, 7])])?.id).toBe('p10');
  });

  it('las vetadas nunca ganan', () => {
    expect(votar([c('a', [10, 10], 0, true), c('b', [1, 2])])?.id).toBe('b');
  });

  it('texto literal exacto', () => {
    expect(votar([c('a', [7, 8])])?.texto).toBe('es el que menos disgusta al que más disgusta: puntuación mínima 7/10');
  });

  it('todas vetadas → null', () => {
    expect(votar([c('a', [9], 1, true), c('b', [8], 1, true)])).toBeNull();
    expect(votar([])).toBeNull();
  });
});
