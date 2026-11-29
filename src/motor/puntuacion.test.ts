import { describe, expect, it } from 'vitest';
import type { Interes, Preferencias, Temporal } from '../contenido/esquemas.js';
import { CATALOGO_PRUEBA, planDePrueba } from './fixtures.js';
import { cumple } from './filtro.js';
import { generarOpciones, type Opcion } from './opciones.js';
import { puntua } from './puntuacion.js';

function prefs(cambios: Partial<Preferencias> = {}): Preferencias {
  return {
    presupuesto_max: 20,
    intereses: [],
    energia: 2,
    franjas: { sabado: [{ desde: '00:00', hasta: '23:59' }], domingo: [{ desde: '00:00', hasta: '23:59' }] },
    ambiente: 'igual',
    lineas_rojas: [],
    ...cambios,
  };
}

const op = (plan = planDePrueba()): Opcion => ({ plan, dia: 'sabado', fecha: '2026-12-05', inicio: '10:00' });

const INTERESES: Interes[][] = [[], ['cultura'], ['naturaleza', 'tranquilo'], ['cultura', 'naturaleza', 'comida', 'deporte', 'tranquilo']];

describe('puntua', () => {
  it('siempre entero en 0..10 y motivo no vacío en un barrido', () => {
    const opciones = generarOpciones(CATALOGO_PRUEBA, '2026-07-04');
    const extremos = [
      planDePrueba({ intereses: ['cultura', 'naturaleza', 'comida', 'deporte'], coste_pp: 0, energia: 2, ambiente: 'exterior' }),
      planDePrueba({ intereses: ['fiesta'], coste_pp: 19, energia: 3, ambiente: 'interior' }),
    ].map((p) => op(p));
    for (const o of [...opciones, ...extremos])
      for (const intereses of INTERESES)
        for (const presupuesto_max of [0, 5, 20, 100])
          for (const energia of [1, 2, 3])
            for (const ambiente of ['interior', 'exterior', 'igual'] as const)
              for (const temporales of [[], [{ tipo: 'energia_delta', delta: 1 }], [{ tipo: 'energia_delta', delta: -1 }, { tipo: 'energia_delta', delta: -1 }]] as Temporal[][]) {
                const r = puntua(o, prefs({ intereses, presupuesto_max, energia, ambiente }), temporales);
                expect(Number.isInteger(r.puntos)).toBe(true);
                expect(r.puntos).toBeGreaterThanOrEqual(0);
                expect(r.puntos).toBeLessThanOrEqual(10);
                expect(r.motivo.trim().length).toBeGreaterThan(0);
              }
  });

  it('acota a 10 el máximo teórico', () => {
    const plan = planDePrueba({ intereses: ['cultura', 'naturaleza', 'comida', 'deporte'], coste_pp: 0, energia: 2, ambiente: 'exterior' });
    const p = prefs({ intereses: ['cultura', 'naturaleza', 'comida', 'deporte'], ambiente: 'exterior' });
    expect(puntua(op(plan), p).puntos).toBe(10);
  });

  it('fórmula: base 5, intereses, coste, energía y ambiente', () => {
    const p = prefs({ intereses: ['cultura'], presupuesto_max: 20, energia: 2, ambiente: 'interior' });
    // 5 + 1 (interés) + 1 (8 ≤ 10) − 0 (energía) + 1 (interior) = 8
    expect(puntua(op(planDePrueba({ coste_pp: 8, energia: 2, ambiente: 'interior' })), p).puntos).toBe(8);
    // 5 + 1 − 1 (15 > 10 y < 20) − 1 (energía 3 vs 2) − 1 (exterior) = 3
    expect(puntua(op(planDePrueba({ coste_pp: 15, energia: 3, ambiente: 'exterior' })), p).puntos).toBe(3);
    // coste igual al máximo: 0
    expect(puntua(op(planDePrueba({ coste_pp: 20, energia: 2, ambiente: 'interior' })), p).puntos).toBe(7);
  });

  it('determinista', () => {
    const o = op();
    const p = prefs({ intereses: ['cultura'] });
    expect(puntua(o, p)).toEqual(puntua(o, p));
  });

  it('un plan gratis de interés coincidente puntúa más que uno caro sin interés', () => {
    const p = prefs({ intereses: ['naturaleza'], presupuesto_max: 30 });
    const gratis = planDePrueba({ intereses: ['naturaleza'], coste_pp: 0 });
    const caro = planDePrueba({ intereses: ['fiesta'], coste_pp: 25 });
    expect(puntua(op(gratis), p).puntos).toBeGreaterThan(puntua(op(caro), p).puntos);
  });

  it('energia_delta cambia los puntos pero no el resultado de cumple', () => {
    const o = op(planDePrueba({ energia: 3 }));
    const p = prefs({ energia: 2 });
    const t: Temporal[] = [{ tipo: 'energia_delta', delta: 1 }];
    expect(puntua(o, p, t).puntos).toBe(puntua(o, p).puntos + 1);
    expect(cumple(o, p, t)).toEqual(cumple(o, p));
  });

  it('la energía preferida se acota a 1..3', () => {
    const o = op(planDePrueba({ energia: 3 }));
    const p = prefs({ energia: 3 });
    expect(puntua(o, p, [{ tipo: 'energia_delta', delta: 1 }]).puntos).toBe(puntua(o, p).puntos);
  });

  it('motivo nombra el factor de mayor peso, con desempate intereses > coste > energía > ambiente', () => {
    const p = prefs({ intereses: ['cultura', 'comida'], presupuesto_max: 20 });
    expect(puntua(op(planDePrueba({ intereses: ['cultura', 'comida'], coste_pp: 15 })), p).motivo).toMatch(/intereses/);
    expect(puntua(op(planDePrueba({ intereses: ['fiesta'], coste_pp: 0 })), p).motivo).toMatch(/gratis/);
    // intereses +2 y coste +2 empatan: gana intereses.
    expect(puntua(op(planDePrueba({ intereses: ['cultura', 'comida'], coste_pp: 0 })), p).motivo).toMatch(/intereses/);
  });
});
