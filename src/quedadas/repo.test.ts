import { describe, expect, it } from 'vitest';
import { cargarPersonas } from '../contenido/cargar.js';
import { sembrarPersonas } from '../contenido/sembrar.js';
import { openDb } from '../db.js';
import {
  actualizarEstado,
  crearQuedada,
  eventosDesde,
  insertarEvento,
  leerQuedada,
  listarParticipantes,
  type Evento,
} from './repo.js';

const NOW = new Date('2026-01-01T10:00:00Z');

function bd() {
  const db = openDb(':memory:');
  sembrarPersonas(db, cargarPersonas(), NOW);
  return db;
}

function nueva(db = bd(), participantes = ['lucia', 'marcos', 'dani']) {
  crearQuedada(db, { id: 'q1', sabado: '2026-01-03', semilla: 42, maxRondas: 6, rapida: false, now: NOW, participantes });
  return db;
}

const ev = (seq: number, extra: Partial<Evento> = {}): Evento => ({
  quedada_id: 'q1',
  seq,
  tipo: 'moderador',
  ronda: 1,
  version_plan: 0,
  agente_id: null,
  payload: { texto: `mensaje ${seq}` },
  creado_el: NOW.toISOString(),
  ...extra,
});

describe('repo de quedadas', () => {
  it('crearQuedada guarda la quedada en negociando con su semilla y max_rondas', () => {
    const db = nueva();
    expect(leerQuedada(db, 'q1')).toMatchObject({
      id: 'q1',
      sabado: '2026-01-03',
      semilla: 42,
      max_rondas: 6,
      estado: 'negociando',
      version_plan: 0,
      reaperturas: 0,
      plan_final: null,
      motivo_cierre: null,
      rapida: false,
      creada_el: NOW.toISOString(),
    });
    expect(leerQuedada(db, 'no-existe')).toBeNull();
  });

  it('congela persona_json con orden y local=1; editar el agente después no la cambia', () => {
    const db = nueva();
    const antes = listarParticipantes(db, 'q1');
    expect(antes.map((p) => [p.agente_id, p.orden, p.local])).toEqual([
      ['lucia', 0, true],
      ['marcos', 1, true],
      ['dani', 2, true],
    ]);
    const lucia = cargarPersonas().find((p) => p.id === 'lucia')!;
    expect(antes[0]!.persona).toEqual({ id: 'lucia', personalidad: lucia.personalidad, preferencias: lucia.preferencias });
    expect(antes[0]!.temporales).toEqual([]);

    db.prepare('UPDATE agente SET preferencias_json = ?, personalidad_json = ? WHERE id = ?').run(
      JSON.stringify({ ...lucia.preferencias, presupuesto_max: 1 }),
      JSON.stringify({ ...lucia.personalidad, nombre: 'Otra' }),
      'lucia',
    );
    const fila = db.prepare('SELECT persona_json FROM participante WHERE quedada_id = ? AND agente_id = ?').get('q1', 'lucia') as {
      persona_json: string;
    };
    expect(JSON.parse(fila.persona_json)).toEqual(antes[0]!.persona);
    expect(listarParticipantes(db, 'q1')[0]!.persona.personalidad.nombre).toBe('Lucía');
  });

  it('crearQuedada con un agente inexistente lanza y no deja nada a medias', () => {
    const db = bd();
    expect(() =>
      crearQuedada(db, { id: 'q2', sabado: '2026-01-03', semilla: 1, maxRondas: 6, rapida: true, now: NOW, participantes: ['lucia', 'nadie'] }),
    ).toThrow(/nadie/);
    expect(leerQuedada(db, 'q2')).toBeNull();
    expect(listarParticipantes(db, 'q2')).toEqual([]);
  });

  it('actualizarEstado cambia estado, motivo, plan y versión', () => {
    const db = nueva();
    actualizarEstado(db, 'q1', {
      estado: 'esperando_aprobaciones',
      motivo_cierre: 'acuerdo',
      plan_final: { plan_id: 'x' },
      version_plan: 1,
    });
    expect(leerQuedada(db, 'q1')).toMatchObject({
      estado: 'esperando_aprobaciones',
      motivo_cierre: 'acuerdo',
      plan_final: { plan_id: 'x' },
      version_plan: 1,
    });
    actualizarEstado(db, 'q1', { estado: 'cancelada', cerrada_el: NOW.toISOString() });
    expect(leerQuedada(db, 'q1')).toMatchObject({ estado: 'cancelada', motivo_cierre: 'acuerdo', cerrada_el: NOW.toISOString() });
  });

  it('insertar dos veces el mismo seq deja una fila y devuelve false la segunda', () => {
    const db = nueva();
    expect(insertarEvento(db, ev(1))).toBe(true);
    expect(insertarEvento(db, ev(1, { payload: { texto: 'otro' } }))).toBe(false);
    const todos = eventosDesde(db, 'q1', 0);
    expect(todos).toHaveLength(1);
    expect(todos[0]!.payload).toEqual({ texto: 'mensaje 1' });
  });

  it('eventosDesde(id, 2) devuelve solo seq > 2, en orden', () => {
    const db = nueva();
    for (const s of [3, 1, 4, 2]) insertarEvento(db, ev(s, { agente_id: s === 4 ? 'lucia' : null, tipo: s === 4 ? 'agente' : 'moderador' }));
    expect(eventosDesde(db, 'q1', 2).map((e) => e.seq)).toEqual([3, 4]);
    expect(eventosDesde(db, 'q1', 2)[1]).toMatchObject({ tipo: 'agente', agente_id: 'lucia', ronda: 1, version_plan: 0 });
    expect(eventosDesde(db, 'otra', 0)).toEqual([]);
  });
});
