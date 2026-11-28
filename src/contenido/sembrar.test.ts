import { describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { cargarPersonas } from './cargar.js';
import { sembrarPersonas } from './sembrar.js';

const now = new Date('2026-01-01T10:00:00Z');
const cuenta = (db: ReturnType<typeof openDb>) =>
  (db.prepare("SELECT count(*) AS n FROM agente WHERE origen = 'ejemplo'").get() as { n: number }).n;

describe('sembrarPersonas', () => {
  const personas = cargarPersonas();

  it('siembra las 4 una sola vez aunque se llame 2 veces', () => {
    const db = openDb(':memory:');
    sembrarPersonas(db, personas, now);
    sembrarPersonas(db, personas, now);
    expect(cuenta(db)).toBe(4);
    const fila = db.prepare("SELECT * FROM agente WHERE id = 'lucia'").get() as Record<string, unknown>;
    expect(fila).toMatchObject({
      origen: 'ejemplo',
      plantilla: 'lucia',
      token_version: 1,
      creado_el: now.toISOString(),
      actualizado_el: now.toISOString(),
    });
    expect(JSON.parse(fila.personalidad_json as string).nombre).toBe('Lucía');
    expect(JSON.parse(fila.preferencias_json as string).presupuesto_max).toBe(30);
  });

  it('solo reaparece la que se borró', () => {
    const db = openDb(':memory:');
    sembrarPersonas(db, personas, now);
    db.prepare("DELETE FROM agente WHERE id = 'ana'").run();
    const despues = new Date('2026-02-01T10:00:00Z');
    sembrarPersonas(db, personas, despues);
    expect(cuenta(db)).toBe(4);
    const fechas = db.prepare('SELECT id, creado_el FROM agente ORDER BY id').all() as { id: string; creado_el: string }[];
    expect(fechas.filter((f) => f.creado_el === despues.toISOString()).map((f) => f.id)).toEqual(['ana']);
  });

  it('no pisa una fila editada', () => {
    const db = openDb(':memory:');
    sembrarPersonas(db, personas, now);
    db.prepare("UPDATE agente SET personalidad_json = '{\"nombre\":\"Otra\"}', token_version = 3 WHERE id = 'dani'").run();
    sembrarPersonas(db, personas, now);
    const fila = db.prepare("SELECT personalidad_json, token_version FROM agente WHERE id = 'dani'").get() as {
      personalidad_json: string;
      token_version: number;
    };
    expect(fila).toEqual({ personalidad_json: '{"nombre":"Otra"}', token_version: 3 });
  });
});
