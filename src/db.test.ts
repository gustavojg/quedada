import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { MIGRATIONS, ampliarCheckMotivoCierre, openDb } from './db.js';

const columnas = (db: ReturnType<typeof openDb>, tabla: string) =>
  (db.prepare(`PRAGMA table_info(${tabla})`).all() as { name: string; pk: number }[]);

describe('modelo de datos', () => {
  const db = openDb(':memory:');

  it('crea las tablas de docs/ARCHITECTURE.md §3.2', () => {
    const tablas = (db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as { name: string }[])
      .map((t) => t.name);
    for (const t of ['meta', 'agente', 'quedada', 'participante', 'evento', 'voto']) expect(tablas, t).toContain(t);
  });

  it('cada tabla tiene sus columnas y su clave primaria', () => {
    const esperado: Record<string, { cols: string[]; pk: string[] }> = {
      agente: { cols: ['origen', 'plantilla', 'personalidad_json', 'preferencias_json', 'token_version', 'creado_el', 'actualizado_el'], pk: ['id'] },
      quedada: { cols: ['sabado', 'semilla', 'max_rondas', 'estado', 'version_plan', 'reaperturas', 'plan_final_json', 'motivo_cierre', 'rapida', 'creada_el', 'cerrada_el'], pk: ['id'] },
      participante: { cols: ['orden', 'local', 'persona_json', 'temporales_json', 'token_hash', 'token_emitido_el'], pk: ['quedada_id', 'agente_id'] },
      evento: { cols: ['tipo', 'ronda', 'version_plan', 'agente_id', 'payload_json', 'creado_el'], pk: ['quedada_id', 'seq'] },
      voto: { cols: ['decision', 'motivos_json', 'comentario', 'via', 'creado_el'], pk: ['quedada_id', 'agente_id', 'version_plan'] },
    };
    for (const [tabla, { cols, pk }] of Object.entries(esperado)) {
      const info = columnas(db, tabla);
      const nombres = info.map((c) => c.name);
      for (const c of [...pk, ...cols]) expect(nombres, `${tabla}.${c}`).toContain(c);
      const clave = info.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
      expect(clave, `PK de ${tabla}`).toEqual(pk);
    }
  });

  it('las migraciones son idempotentes', () => {
    for (const sql of MIGRATIONS) db.exec(sql);
    expect(columnas(db, 'quedada').length).toBeGreaterThan(0);
  });

  it('rechaza estados fuera de la lista', () => {
    expect(() =>
      db.prepare(`INSERT INTO quedada (id, sabado, semilla, max_rondas, estado, creada_el) VALUES ('q1', '2026-11-28', 1, 6, 'otro', '2026-11-27')`).run(),
    ).toThrow();
  });
});

describe('ampliarCheckMotivoCierre', () => {
  const antiguo = MIGRATIONS.map((m) => m.replace(", 'error_interno'", ''));
  const sembrar = (db: DatabaseSync, completo: boolean) => {
    db.exec('PRAGMA foreign_keys = ON');
    for (const sql of antiguo) db.exec(sql);
    db.exec(`INSERT INTO quedada (id, sabado, semilla, max_rondas, estado, creada_el) VALUES ('q1','2026-11-28',1,6,'negociando','x')`);
    db.exec(`INSERT INTO participante (quedada_id, agente_id, orden, persona_json) VALUES ('q1','a',0,'{}')`);
    if (!completo) return;
    db.exec(`INSERT INTO evento VALUES ('q1',1,'moderador',1,0,NULL,'{}','x')`);
    db.exec(`INSERT INTO voto (quedada_id, agente_id, version_plan, decision, via, creado_el) VALUES ('q1','a',0,'si','mesa','x')`);
  };
  const cuenta = (db: DatabaseSync, t: string) => (db.prepare(`SELECT count(*) n FROM ${t}`).get() as { n: number }).n;

  it('conserva datos, admite error_interno y rechaza motivos inválidos', () => {
    const db = new DatabaseSync(':memory:');
    sembrar(db, true);
    expect(() => db.exec(`UPDATE quedada SET motivo_cierre='error_interno'`)).toThrow();
    ampliarCheckMotivoCierre(db);
    for (const t of ['quedada', 'participante', 'evento', 'voto']) expect(cuenta(db, t), t).toBe(1);
    expect(() => db.exec(`UPDATE quedada SET motivo_cierre='error_interno'`)).not.toThrow();
    expect(() => db.exec(`UPDATE quedada SET motivo_cierre='otro'`)).toThrow();
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect((db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys).toBe(1);
  });

  it('es idempotente', () => {
    const db = new DatabaseSync(':memory:');
    sembrar(db, true);
    ampliarCheckMotivoCierre(db);
    ampliarCheckMotivoCierre(db);
    expect(cuenta(db, 'voto')).toBe(1);
  });

  it('openDb sobre un fichero antiguo conserva las filas', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qdb-'));
    const file = path.join(dir, 'app.db');
    const viejo = new DatabaseSync(file);
    sembrar(viejo, false);
    viejo.close();
    const db = openDb(file);
    expect(cuenta(db, 'quedada')).toBe(1);
    expect(cuenta(db, 'participante')).toBe(1);
    db.close();
    fs.rmSync(dir, { recursive: true });
  });
});
