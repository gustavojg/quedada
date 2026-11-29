import { describe, expect, it } from 'vitest';
import { cargarCatalogo } from './cargar.js';
import { interesesDelCatalogo, tiposDelCatalogo, validarTiposExcluidos } from './catalogo.js';
import { EXTERIOR_BARATO, INTERIOR_CARO, PLAN_TIPO, planDePrueba } from '../motor/fixtures.js';

describe('tiposDelCatalogo', () => {
  it('devuelve tipos únicos y ordenados', () => {
    const planes = [
      planDePrueba({ id: 'a', tipo: 'zoo' }),
      planDePrueba({ id: 'b', tipo: 'museo' }),
      planDePrueba({ id: 'c', tipo: 'zoo' }),
    ];
    expect(tiposDelCatalogo(planes)).toEqual(['museo', 'zoo']);
  });

  it('el catálogo real incluye padel', () => {
    expect(tiposDelCatalogo(cargarCatalogo())).toContain('padel');
  });
});

describe('interesesDelCatalogo', () => {
  it('devuelve intereses únicos en el orden del enum', () => {
    const planes = [
      planDePrueba({ id: 'a', intereses: ['tranquilo', 'comida'] }),
      planDePrueba({ id: 'b', intereses: ['cultura', 'comida'] }),
    ];
    expect(interesesDelCatalogo(planes)).toEqual(['cultura', 'comida', 'tranquilo']);
    expect(interesesDelCatalogo([EXTERIOR_BARATO, INTERIOR_CARO, PLAN_TIPO]).length).toBeGreaterThan(0);
  });
});

describe('validarTiposExcluidos', () => {
  const validos = ['museo', 'zoo'];
  it('acepta un tipo existente y otras líneas rojas', () => {
    expect(
      validarTiposExcluidos([{ tipo: 'tipos_excluidos', tipos: ['museo'] }, { tipo: 'sin_coche' }], validos),
    ).toEqual([]);
  });
  it('rechaza un tipo desconocido', () => {
    expect(validarTiposExcluidos([{ tipo: 'tipos_excluidos', tipos: ['museo', 'xyz'] }], validos)).toEqual([
      'tipos_excluidos: «xyz» no es un tipo del catálogo',
    ]);
  });
});
