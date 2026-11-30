import { describe, expect, it } from 'vitest';
import type { OpcionEstructurada } from '../a2a/mensajes.js';
import type { Plan, Preferencias, Temporal } from '../contenido/esquemas.js';
import { TRASLADO_MIN } from '../motor/combinar.js';
import { aOpcionesMotor, revalidar, type ParticipanteGuardia } from './guardia.js';

const SABADO = '2026-01-03';

const plan = (id: string, extra: Partial<Plan> = {}): Plan => ({
  id,
  nombre: `Plan ${id}`,
  tipo: 'museo',
  intereses: ['cultura'],
  zona: 'Centro',
  como_llegar: 'Metro Sol',
  trayecto_min: 20,
  requiere_coche: false,
  coste_pp: 10,
  duracion_min: 120,
  horario: { sabado: [{ desde: '09:00', hasta: '22:00' }], domingo: [{ desde: '09:00', hasta: '22:00' }] },
  temporada: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  ambiente: 'interior',
  energia: 2,
  plan_tipo: false,
  en_casa: false,
  url_oficial: 'https://ejemplo.test',
  revisado_el: '2026-01-01',
  ...extra,
});

const CATALOGO: Plan[] = [
  plan('museo'),
  plan('parque', { tipo: 'parque', ambiente: 'exterior', coste_pp: 0, trayecto_min: 50 }),
  plan('caro', { coste_pp: 25 }),
  plan('coche', { requiere_coche: true } as unknown as Partial<Plan>),
  plan('invierno', { temporada: [6, 7] }),
];

const prefs = (extra: Partial<Preferencias> = {}): Preferencias => ({
  presupuesto_max: 30,
  intereses: ['cultura'],
  energia: 2,
  franjas: { sabado: [{ desde: '09:00', hasta: '23:00' }], domingo: [{ desde: '09:00', hasta: '23:00' }] },
  ambiente: 'igual',
  lineas_rojas: [],
  ...extra,
});

const yo = (p: Preferencias = prefs(), temporales: Temporal[] = [], agente_id = 'a'): ParticipanteGuardia => ({
  agente_id,
  preferencias: p,
  temporales,
});

const op = (plan_id: string, extra: Partial<OpcionEstructurada> = {}): OpcionEstructurada => ({
  plan_id,
  dia: 'sabado',
  hora_inicio: '10:00',
  duracion_min: 120,
  coste_pp: 10,
  zona: 'Centro',
  ...extra,
});

const categorias = (r: ReturnType<typeof revalidar>) => (r.ok ? [] : r.violaciones.map((v) => v.categoria));

describe('guardia: revalidar', () => {
  it('una opción que cumple a todos pasa', () => {
    expect(revalidar(op('museo'), CATALOGO, [yo(), yo(prefs(), [], 'b')], SABADO)).toMatchObject({ ok: true });
  });

  it.each<[string, Preferencias, OpcionEstructurada]>([
    ['distancia_max', prefs({ lineas_rojas: [{ tipo: 'distancia_max', minutos: 30 }] }), op('parque')],
    ['sin_coche', prefs({ lineas_rojas: [{ tipo: 'sin_coche' }] }), op('coche')],
    ['tipos_excluidos', prefs({ lineas_rojas: [{ tipo: 'tipos_excluidos', tipos: ['museo'] }] }), op('museo')],
    ['coste_max', prefs({ lineas_rojas: [{ tipo: 'coste_max', euros: 5 }] }), op('museo')],
    ['ambiente_obligatorio', prefs({ lineas_rojas: [{ tipo: 'ambiente_obligatorio', ambiente: 'exterior' }] }), op('museo')],
    ['presupuesto', prefs({ presupuesto_max: 20 }), op('caro')],
    ['franja', prefs({ franjas: { sabado: [{ desde: '18:00', hasta: '23:00' }], domingo: [] } }), op('museo')],
  ])('detecta %s de un tercero', (categoria, p, opcion) => {
    const r = revalidar(opcion, CATALOGO, [yo(), yo(p, [], 'tercero')], SABADO);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.violaciones.map((v) => v.categoria)).toContain(categoria);
      expect(r.violaciones.every((v) => v.agente_id === 'tercero')).toBe(true);
      expect(r.violaciones[0]!.detalle.length).toBeGreaterThan(0);
    }
  });

  it.each<[string, Temporal, OpcionEstructurada]>([
    ['temporal_excluir_opcion', { tipo: 'excluir_opcion', plan_id: 'museo', dia: 'sabado', hora: '10:00' }, op('museo')],
    ['temporal_coste', { tipo: 'coste_max', euros: 5 }, op('museo')],
    ['temporal_trayecto', { tipo: 'trayecto_max', minutos: 10 }, op('museo')],
    ['temporal_franja', { tipo: 'quitar_franja', dia: 'sabado', desde: '09:00', hasta: '13:00' }, op('museo')],
    ['temporal_tipo', { tipo: 'excluir_tipo', tipo_plan: 'museo' }, op('museo')],
  ])('detecta la temporal %s', (categoria, t, opcion) => {
    expect(categorias(revalidar(opcion, CATALOGO, [yo(prefs(), [t])], SABADO))).toContain(categoria);
  });

  it('energia_delta es blanda: no bloquea', () => {
    expect(revalidar(op('museo'), CATALOGO, [yo(prefs(), [{ tipo: 'energia_delta', delta: 1 }])], SABADO).ok).toBe(true);
  });

  it('usa el catálogo, no los números del mensaje', () => {
    const r = revalidar(op('caro', { coste_pp: 1 }), CATALOGO, [yo(prefs({ presupuesto_max: 20 }))], SABADO);
    expect(categorias(r)).toContain('presupuesto');
  });

  it('un plan desconocido no pasa', () => {
    expect(categorias(revalidar(op('no-existe'), CATALOGO, [yo()], SABADO))).toEqual(['plan_desconocido']);
  });

  it('fuera del horario del plan o de temporada no pasa', () => {
    expect(categorias(revalidar(op('museo', { hora_inicio: '21:00' }), CATALOGO, [yo()], SABADO))).toContain('horario');
    expect(categorias(revalidar(op('invierno'), CATALOGO, [yo()], SABADO))).toContain('horario');
  });

  it('combinación: cada plan por separado y el bloque completo (coste sumado y franja)', () => {
    const combinada = op('museo', { plan_id_2: 'parque' });
    expect(revalidar(combinada, CATALOGO, [yo()], SABADO).ok).toBe(true);
    // Cada plan por separado cabe en 12 €, pero juntos suman 10 + 10 > 12.
    const dos = op('museo', { plan_id_2: 'museo2' });
    const cat = [...CATALOGO, plan('museo2')];
    expect(categorias(revalidar(dos, cat, [yo(prefs({ presupuesto_max: 12 }))], SABADO))).toContain('presupuesto');
    // El bloque (120 + 30 + 120 min desde las 10:00) acaba a las 14:30: no cabe en una franja hasta las 14:00.
    const franja = prefs({ franjas: { sabado: [{ desde: '09:00', hasta: '14:00' }], domingo: [] } });
    expect(categorias(revalidar(dos, cat, [yo(franja)], SABADO))).toContain('franja');
    // Y una línea roja del segundo plan.
    const sinParques = prefs({ lineas_rojas: [{ tipo: 'tipos_excluidos', tipos: ['parque'] }] });
    expect(categorias(revalidar(combinada, CATALOGO, [yo(sinParques)], SABADO))).toContain('tipos_excluidos');
  });

  it('aOpcionesMotor coloca el segundo plan tras el traslado y suma duración y coste', () => {
    const ops = aOpcionesMotor(op('museo', { plan_id_2: 'parque' }), CATALOGO, SABADO)!;
    expect(ops).toHaveLength(3);
    expect(ops[1]!.inicio).toBe(TRASLADO_MIN === 30 ? '12:30' : ops[1]!.inicio);
    expect(ops[2]!.plan.duracion_min).toBe(120 + TRASLADO_MIN + 120);
    expect(ops[2]!.plan.coste_pp).toBe(10);
    expect(ops[0]!.fecha).toBe(SABADO);
    expect(aOpcionesMotor(op('museo', { dia: 'domingo' }), CATALOGO, SABADO)![0]!.fecha).toBe('2026-01-04');
  });
});
