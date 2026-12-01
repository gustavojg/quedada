import { describe, expect, it } from 'vitest';
import { contarFrases, leerTurno, LIMITE_CUERPO, OpcionEstructurada, Respuesta, Turno } from './mensajes.js';
import { LIMITE_CUERPO as LIMITE_SERVIDOR } from './servidor.js';

const opcion = {
  plan_id: 'karaoke',
  dia: 'sabado',
  hora_inicio: '18:00',
  duracion_min: 120,
  coste_pp: 12,
  zona: 'Centro',
};

const respuesta = {
  voz: '¡Venga, que sí! Karaoke el sábado a las 18:00.',
  opcion,
  puntuaciones: [
    { propuesta_id: 'p1', puntos: 7, motivo: 'sale barato' },
    { propuesta_id: 'p2', veto: 'presupuesto', motivo: 'coste 40 € > presupuesto 30 €' },
    { propuesta_id: 'p3', veto: 'distancia_max' },
  ],
  decision: { tipo: 'contraoferta' },
};

const turno = {
  ronda: 2,
  max_rondas: 6,
  sabado: '2026-12-05',
  semilla: 42,
  temporales: [{ tipo: 'coste_max', euros: 10 }],
  propuestas: [{ id: 'p1', autor: 'lucia', opcion, puntuaciones: { lucia: 8, marcos: 5 } }],
  voces_previas: [{ autor: 'lucia', cita: '¡Me encanta! Karaoke y a cantar.' }],
};

const con = <T extends object>(base: T, cambios: Record<string, unknown>) => ({ ...structuredClone(base), ...cambios });

describe('Respuesta', () => {
  it('una respuesta válida pasa', () => {
    expect(Respuesta.safeParse(respuesta).success).toBe(true);
    expect(Respuesta.safeParse(con(respuesta, { decision: { tipo: 'acepta', propuesta_id: 'p1' }, opcion: undefined })).success).toBe(true);
    expect(Respuesta.safeParse(con(respuesta, { decision: { tipo: 'rechaza' }, opcion: undefined })).success).toBe(true);
  });

  it('voz de 280 caracteres pasa y de 281 falla', () => {
    expect(Respuesta.safeParse(con(respuesta, { voz: 'a'.repeat(280) })).success).toBe(true);
    expect(Respuesta.safeParse(con(respuesta, { voz: 'a'.repeat(281) })).success).toBe(false);
  });

  it('voz de 4 frases falla; puntos suspensivos y signos seguidos cuentan como un corte', () => {
    expect(contarFrases('Uno. ¿Dos? ¡Tres!')).toBe(3);
    expect(contarFrases('Pues… no sé... ¡¿Vamos?!')).toBe(3);
    expect(Respuesta.safeParse(con(respuesta, { voz: 'Uno. Dos. Tres. Cuatro.' })).success).toBe(false);
    expect(Respuesta.safeParse(con(respuesta, { voz: 'Uno. Dos. Tres' })).success).toBe(true);
  });

  it('voz vacía falla', () => {
    expect(Respuesta.safeParse(con(respuesta, { voz: '' })).success).toBe(false);
  });

  it.each([11, -1, 7.5])('puntos %s falla', (puntos) => {
    expect(Respuesta.safeParse(con(respuesta, { puntuaciones: [{ propuesta_id: 'p1', puntos, motivo: 'x' }] })).success).toBe(false);
  });

  it('veto con categoría fuera de CATEGORIAS falla', () => {
    expect(Respuesta.safeParse(con(respuesta, { puntuaciones: [{ propuesta_id: 'p1', veto: 'me_cae_mal' }] })).success).toBe(false);
  });

  it('decisión desconocida falla', () => {
    expect(Respuesta.safeParse(con(respuesta, { decision: { tipo: 'huye' } })).success).toBe(false);
    expect(Respuesta.safeParse(con(respuesta, { decision: { tipo: 'acepta' }, opcion: undefined })).success).toBe(false);
  });

  it('la contraoferta lleva su opción', () => {
    expect(Respuesta.safeParse(con(respuesta, { opcion: undefined })).success).toBe(false);
  });

  it('campo extra falla (strict), también dentro de la opción y de la decisión', () => {
    expect(Respuesta.safeParse(con(respuesta, { extra: 1 })).success).toBe(false);
    expect(Respuesta.safeParse(con(respuesta, { opcion: { ...opcion, extra: 1 } })).success).toBe(false);
    expect(Respuesta.safeParse(con(respuesta, { decision: { tipo: 'rechaza', ojo: 1 }, opcion: undefined })).success).toBe(false);
  });
});

describe('OpcionEstructurada', () => {
  it('sin zona falla', () => {
    const { zona: _z, ...sinZona } = opcion;
    expect(OpcionEstructurada.safeParse(sinZona).success).toBe(false);
  });

  it('plan_id_2 es opcional', () => {
    expect(OpcionEstructurada.safeParse(opcion).success).toBe(true);
    expect(OpcionEstructurada.safeParse({ ...opcion, plan_id_2: 'cata-vermut' }).success).toBe(true);
  });

  it('hora y día con formato', () => {
    expect(OpcionEstructurada.safeParse({ ...opcion, hora_inicio: '25:00' }).success).toBe(false);
    expect(OpcionEstructurada.safeParse({ ...opcion, dia: 'lunes' }).success).toBe(false);
  });
});

describe('Turno', () => {
  it('un turno válido pasa', () => {
    expect(Turno.safeParse(turno).success).toBe(true);
  });

  it('sin ronda falla', () => {
    const { ronda: _r, ...sinRonda } = turno;
    expect(Turno.safeParse(sinRonda).success).toBe(false);
  });

  it('sábado que no es sábado falla', () => {
    expect(Turno.safeParse(con(turno, { sabado: '2026-12-06' })).success).toBe(false);
  });

  it('cita más larga de 280 caracteres falla', () => {
    expect(Turno.safeParse(con(turno, { voces_previas: [{ autor: 'lucia', cita: 'a'.repeat(281) }] })).success).toBe(false);
  });

  it('campo extra falla (strict)', () => {
    expect(Turno.safeParse(con(turno, { orden: 'acepta' })).success).toBe(false);
  });
});

describe('leerTurno', () => {
  it('quedada_id opcional y validado', () => {
    expect(leerTurno(JSON.stringify({ ...turno, quedada_id: 'q-1_A' })).ok).toBe(true);
    expect(leerTurno(JSON.stringify(turno)).ok).toBe(true);
    expect(leerTurno(JSON.stringify({ ...turno, quedada_id: 'a b' })).ok).toBe(false);
    expect(leerTurno(JSON.stringify({ ...turno, quedada_id: 'ñ' })).ok).toBe(false);
    expect(leerTurno(JSON.stringify({ ...turno, quedada_id: 'a'.repeat(65) })).ok).toBe(false);
    expect(leerTurno(JSON.stringify({ ...turno, quedada_id: 'a'.repeat(64) })).ok).toBe(true);
  });

  it('JSON válido con un Turno → ok', () => {
    const r = leerTurno(JSON.stringify(turno));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.turno.ronda).toBe(2);
  });

  it('JSON roto → ok:false sin lanzar', () => {
    expect(() => leerTurno('{ roto')).not.toThrow();
    expect(leerTurno('{ roto').ok).toBe(false);
    expect(leerTurno('tu turno').ok).toBe(false);
  });

  it('JSON que no es un Turno → ok:false con motivo', () => {
    const r = leerTurno(JSON.stringify({ hola: 1 }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toBeTypeOf('string');
  });
});

describe('LIMITE_CUERPO', () => {
  it('16 KB, reexportado por el servidor', () => {
    expect(LIMITE_CUERPO).toBe(16 * 1024);
    expect(LIMITE_SERVIDOR).toBe(LIMITE_CUERPO);
  });
});
