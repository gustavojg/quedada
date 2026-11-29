import { describe, expect, it } from 'vitest';
import { cargarPersonas } from '../contenido/cargar.js';
import { sembrarPersonas } from '../contenido/sembrar.js';
import { openDb } from '../db.js';
import { crearQuedada, eventosDesde, type Evento } from '../quedadas/repo.js';
import { crearBus, emitir } from './bus.js';

const NOW = new Date('2026-01-01T10:00:00Z');

function bd() {
  const db = openDb(':memory:');
  sembrarPersonas(db, cargarPersonas(), NOW);
  crearQuedada(db, { id: 'q1', sabado: '2026-01-03', semilla: 1, maxRondas: 6, rapida: false, now: NOW, participantes: ['lucia', 'dani'] });
  crearQuedada(db, { id: 'q2', sabado: '2026-01-03', semilla: 1, maxRondas: 6, rapida: false, now: NOW, participantes: ['lucia', 'dani'] });
  return db;
}

const ev = (seq: number, quedada_id = 'q1'): Evento => ({
  quedada_id,
  seq,
  tipo: 'moderador',
  ronda: 1,
  version_plan: 0,
  agente_id: null,
  payload: { texto: `m${seq}` },
  creado_el: NOW.toISOString(),
});

describe('bus del moderador', () => {
  it('emitir guarda en evento y notifica a los suscriptores de esa quedada una vez', () => {
    const db = bd();
    const bus = crearBus();
    const a: number[] = [];
    const b: number[] = [];
    const otra: number[] = [];
    bus.suscribir('q1', (e) => a.push(e.seq));
    bus.suscribir('q1', (e) => b.push(e.seq));
    bus.suscribir('q2', (e) => otra.push(e.seq));
    expect(emitir(db, bus, ev(1))).toBe(true);
    expect(a).toEqual([1]);
    expect(b).toEqual([1]);
    expect(otra).toEqual([]);
    expect(eventosDesde(db, 'q1', 0).map((e) => e.seq)).toEqual([1]);
  });

  it('un evento repetido (mismo seq) no se publica', () => {
    const db = bd();
    const bus = crearBus();
    const vistos: number[] = [];
    bus.suscribir('q1', (e) => vistos.push(e.seq));
    emitir(db, bus, ev(1));
    expect(emitir(db, bus, ev(1))).toBe(false);
    emitir(db, bus, ev(2));
    expect(vistos).toEqual([1, 2]);
  });

  it('tras desuscribirse no llega nada', () => {
    const db = bd();
    const bus = crearBus();
    const vistos: number[] = [];
    const salir = bus.suscribir('q1', (e) => vistos.push(e.seq));
    emitir(db, bus, ev(1));
    salir();
    emitir(db, bus, ev(2));
    expect(vistos).toEqual([1]);
  });

  it('un suscriptor que lanza no impide que lleguen los demás', () => {
    const db = bd();
    const bus = crearBus();
    const vistos: number[] = [];
    bus.suscribir('q1', () => {
      throw new Error('roto');
    });
    bus.suscribir('q1', (e) => vistos.push(e.seq));
    expect(() => emitir(db, bus, ev(1))).not.toThrow();
    expect(vistos).toEqual([1]);
  });
});
