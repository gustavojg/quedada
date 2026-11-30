import { describe, expect, it } from 'vitest';
import { Temporal } from '../contenido/esquemas.js';
import { planDePrueba } from './fixtures.js';
import { contextoDeRechazo, MOTIVOS, temporalesDeRechazo, type ContextoRechazo, type PlanRechazado } from './rechazo.js';

const PLAN: PlanRechazado = { plan_id: 'museo-x', dia: 'sabado', hora_inicio: '11:00', duracion_min: 120, coste_pp: 12 };
const CTX: ContextoRechazo = { tipo_plan: 'museo', trayecto_min: 25 };
const COMUN = { tipo: 'excluir_opcion', plan_id: 'museo-x', dia: 'sabado', hora: '11:00' } as const;

describe('rechazo: tabla de F4', () => {
  it('MOTIVOS es la lista cerrada', () => {
    expect(MOTIVOS).toEqual(['muy_caro', 'lejos', 'no_puedo_dia_hora', 'tipo_plan', 'demasiado_movido', 'demasiado_tranquilo', 'otro']);
  });

  it.each([
    ['muy_caro', { tipo: 'coste_max', euros: 11 }],
    ['lejos', { tipo: 'trayecto_max', minutos: 15 }],
    ['no_puedo_dia_hora', { tipo: 'quitar_franja', dia: 'sabado', desde: '11:00', hasta: '13:00' }],
    ['tipo_plan', { tipo: 'excluir_tipo', tipo_plan: 'museo' }],
    ['demasiado_movido', { tipo: 'energia_delta', delta: -1 }],
    ['demasiado_tranquilo', { tipo: 'energia_delta', delta: 1 }],
  ] as const)('%s: fila común primero y luego su fila', (motivo, fila) => {
    const ts = temporalesDeRechazo(PLAN, [motivo], CTX);
    expect(ts).toEqual([COMUN, fila]);
    for (const t of ts) expect(Temporal.parse(t)).toEqual(t);
  });

  it('otro: solo la fila común', () => {
    expect(temporalesDeRechazo(PLAN, ['otro'], CTX)).toEqual([COMUN]);
  });
});

describe('rechazo: casos límite', () => {
  it('coste 0 € no baja de 0', () => {
    expect(temporalesDeRechazo({ ...PLAN, coste_pp: 0 }, ['muy_caro'], CTX)[1]).toEqual({ tipo: 'coste_max', euros: 0 });
    expect(temporalesDeRechazo({ ...PLAN, coste_pp: 0.5 }, ['muy_caro'], CTX)[1]).toEqual({ tipo: 'coste_max', euros: 0 });
  });

  it('coste_max nunca supera el original', () => {
    for (const coste of [0, 0.5, 1, 3.5, 12, 99]) {
      const t = temporalesDeRechazo({ ...PLAN, coste_pp: coste }, ['muy_caro'], CTX)[1]!;
      expect(t.tipo === 'coste_max' && t.euros <= coste && t.euros >= 0).toBe(true);
    }
  });

  it('trayecto 5 min da 0', () => {
    expect(temporalesDeRechazo(PLAN, ['lejos'], { ...CTX, trayecto_min: 5 })[1]).toEqual({ tipo: 'trayecto_max', minutos: 0 });
  });

  it('dos motivos a la vez suman sus filas sin duplicar', () => {
    const ts = temporalesDeRechazo(PLAN, ['muy_caro', 'lejos', 'muy_caro', 'otro'], CTX);
    expect(ts).toEqual([COMUN, { tipo: 'coste_max', euros: 11 }, { tipo: 'trayecto_max', minutos: 15 }]);
  });

  it('plan combinado excluye ambas opciones', () => {
    const ts = temporalesDeRechazo({ ...PLAN, plan_id_2: 'cena-y' }, ['otro'], { ...CTX, hora_inicio_2: '13:30' });
    expect(ts).toEqual([COMUN, { tipo: 'excluir_opcion', plan_id: 'cena-y', dia: 'sabado', hora: '13:30' }]);
  });

  it('plan combinado sin hora del segundo plan lanza error', () => {
    expect(() => temporalesDeRechazo({ ...PLAN, plan_id_2: 'cena-y' }, ['otro'], CTX)).toThrow();
  });

  it('motivos vacío o desconocido lanza error', () => {
    expect(() => temporalesDeRechazo(PLAN, [], CTX)).toThrow();
    expect(() => temporalesDeRechazo(PLAN, ['carisimo' as never], CTX)).toThrow();
  });

  it('franja que acabaría pasada la medianoche se corta en 23:59', () => {
    const ts = temporalesDeRechazo({ ...PLAN, hora_inicio: '23:00' }, ['no_puedo_dia_hora'], CTX);
    expect(ts[1]).toEqual({ tipo: 'quitar_franja', dia: 'sabado', desde: '23:00', hasta: '23:59' });
  });
});

describe('contextoDeRechazo: del catálogo', () => {
  const a = planDePrueba({ id: 'plan-a', tipo: 'museo', trayecto_min: 25, duracion_min: 90 });
  const b = planDePrueba({ id: 'plan-b', tipo: 'restaurante', trayecto_min: 40 });

  it('plan simple: tipo y trayecto del catálogo', () => {
    expect(contextoDeRechazo({ ...PLAN, plan_id: 'plan-a' }, [a, b])).toEqual({ tipo_plan: 'museo', trayecto_min: 25 });
  });

  it('plan combinado: trayecto mayor, tipo del segundo y hora real del segundo (tras el traslado)', () => {
    const ctx = contextoDeRechazo({ ...PLAN, plan_id: 'plan-a', plan_id_2: 'plan-b' }, [a, b]);
    expect(ctx).toEqual({ tipo_plan: 'museo', tipo_plan_2: 'restaurante', trayecto_min: 40, hora_inicio_2: '13:00' });
    const ts = temporalesDeRechazo({ ...PLAN, plan_id: 'plan-a', plan_id_2: 'plan-b' }, ['tipo_plan'], ctx);
    expect(ts).toEqual([
      { tipo: 'excluir_opcion', plan_id: 'plan-a', dia: 'sabado', hora: '11:00' },
      { tipo: 'excluir_opcion', plan_id: 'plan-b', dia: 'sabado', hora: '13:00' },
      { tipo: 'excluir_tipo', tipo_plan: 'museo' },
      { tipo: 'excluir_tipo', tipo_plan: 'restaurante' },
    ]);
  });

  it('plan que no está en el catálogo lanza error', () => {
    expect(() => contextoDeRechazo({ ...PLAN, plan_id: 'no-existe' }, [a])).toThrow();
  });
});
