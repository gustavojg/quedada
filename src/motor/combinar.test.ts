import { describe, expect, it } from 'vitest';
import type { Dia, Plan, Preferencias, Temporal } from '../contenido/esquemas.js';
import { combinar, TRASLADO_MIN } from './combinar.js';
import { planDePrueba } from './fixtures.js';
import type { Opcion } from './opciones.js';

function prefs(cambios: Partial<Preferencias> = {}): Preferencias {
  return {
    presupuesto_max: 20,
    intereses: [],
    energia: 2,
    franjas: { sabado: [{ desde: '10:00', hasta: '14:00' }], domingo: [{ desde: '10:00', hasta: '14:00' }] },
    ambiente: 'igual',
    lineas_rojas: [],
    ...cambios,
  };
}

function op(plan: Plan, inicio = '10:00', dia: Dia = 'sabado'): Opcion {
  return { plan, dia, fecha: dia === 'sabado' ? '2026-12-05' : '2026-12-06', inicio };
}

// 60 + 90 + 30 = 180 min: cabe en 10:00-14:00 (240 min). Coste 5 + 8 = 13 ≤ 20.
const A = planDePrueba({ id: 'prueba-a', zona: 'Centro', coste_pp: 5, duracion_min: 60 });
const B = planDePrueba({ id: 'prueba-b', zona: 'Centro', coste_pp: 8, duracion_min: 90 });

const persona = (p: Partial<Preferencias> = {}, temporales: Temporal[] = []) => ({ prefs: prefs(p), temporales });

describe('combinar', () => {
  it('combina sumando duraciones + 30 de traslado y costes', () => {
    expect(TRASLADO_MIN).toBe(30);
    expect(combinar(op(A), op(B), persona())).toEqual({
      plan_id: 'prueba-a',
      plan_id_2: 'prueba-b',
      dia: 'sabado',
      fecha: '2026-12-05',
      inicio: '10:00',
      duracion_min: 180,
      coste_pp: 13,
      zona: 'Centro',
    });
  });

  it('cabe justo al límite de la franja', () => {
    const largo = planDePrueba({ id: 'prueba-c', coste_pp: 1, duracion_min: 150 });
    // 60 + 150 + 30 = 240 = 10:00-14:00.
    expect(combinar(op(A), op(largo), persona())).not.toBeNull();
  });

  it('null si la suma + 30 no cabe en la franja desde la hora elegida', () => {
    const largo = planDePrueba({ id: 'prueba-c', coste_pp: 1, duracion_min: 151 });
    expect(combinar(op(A), op(largo), persona())).toBeNull();
    // Desde las 11:30 ya no caben los 180 min.
    expect(combinar(op(A, '11:30'), op(B, '11:30'), persona())).toBeNull();
  });

  it('null si la suma de costes pasa del presupuesto', () => {
    expect(combinar(op(A), op(B), persona({ presupuesto_max: 12 }))).toBeNull();
    expect(combinar(op(A), op(B), persona({ presupuesto_max: 13 }))).not.toBeNull();
  });

  it('null si la suma pasa de un coste máximo temporal', () => {
    expect(combinar(op(A), op(B), persona({}, [{ tipo: 'coste_max', euros: 10 }]))).toBeNull();
  });

  it('null si es el mismo plan', () => {
    expect(combinar(op(A), op(A, '12:00'), persona())).toBeNull();
  });

  it('null si el día difiere', () => {
    expect(combinar(op(A, '10:00', 'sabado'), op(B, '10:00', 'domingo'), persona())).toBeNull();
  });

  it('null si uno de los planes viola por separado una línea roja', () => {
    const lejos = planDePrueba({ id: 'prueba-lejos', coste_pp: 1, trayecto_min: 50, duracion_min: 30 });
    expect(combinar(op(A), op(lejos), persona({ lineas_rojas: [{ tipo: 'distancia_max', minutos: 30 }] }))).toBeNull();
  });

  it('null si el segundo plan no está abierto a la hora en que empezaría', () => {
    const temprano = planDePrueba({
      id: 'prueba-temprano',
      coste_pp: 1,
      duracion_min: 60,
      horario: { sabado: [{ desde: '09:00', hasta: '11:00' }], domingo: [] },
    });
    expect(combinar(op(A), op(temprano, '09:00'), persona())).toBeNull();
  });

  it('zonas distintas se unen', () => {
    const otra = planDePrueba({ id: 'prueba-b', zona: 'Lavapiés', coste_pp: 8, duracion_min: 90 });
    expect(combinar(op(A), op(otra), persona())?.zona).toBe('Centro y Lavapiés');
  });
});
