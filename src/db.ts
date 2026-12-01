import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Base de datos SQLite (módulo integrado de Node). Un fichero DATA_DIR/app.db.
 * Las migraciones son aditivas e idempotentes: se añaden al final de MIGRATIONS, nunca se editan.
 */
export const MIGRATIONS: string[] = [
  `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  // Modelo de datos de Quedada (docs/ARCHITECTURE.md §3.2). Fechas en texto ISO.
  `CREATE TABLE IF NOT EXISTS agente (
    id TEXT PRIMARY KEY,
    origen TEXT NOT NULL CHECK (origen IN ('ejemplo', 'propio')),
    plantilla TEXT,
    personalidad_json TEXT NOT NULL,
    preferencias_json TEXT NOT NULL,
    token_version INTEGER NOT NULL DEFAULT 1,
    creado_el TEXT NOT NULL,
    actualizado_el TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS quedada (
    id TEXT PRIMARY KEY,
    sabado TEXT NOT NULL,
    semilla INTEGER NOT NULL,
    max_rondas INTEGER NOT NULL,
    estado TEXT NOT NULL CHECK (estado IN ('negociando', 'esperando_aprobaciones', 'aprobada', 'sin_acuerdo', 'cancelada')),
    version_plan INTEGER NOT NULL DEFAULT 0,
    reaperturas INTEGER NOT NULL DEFAULT 0,
    plan_final_json TEXT,
    motivo_cierre TEXT CHECK (motivo_cierre IN ('acuerdo', 'votacion', 'sin_plan', 'sin_plan_reapertura', 'agente_no_responde')),
    rapida INTEGER NOT NULL DEFAULT 0,
    creada_el TEXT NOT NULL,
    cerrada_el TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS participante (
    quedada_id TEXT NOT NULL REFERENCES quedada(id) ON DELETE CASCADE,
    agente_id TEXT NOT NULL,
    orden INTEGER NOT NULL,
    local INTEGER NOT NULL DEFAULT 1,
    persona_json TEXT NOT NULL,
    temporales_json TEXT NOT NULL DEFAULT '[]',
    token_hash TEXT,
    token_emitido_el TEXT,
    PRIMARY KEY (quedada_id, agente_id)
  )`,
  `CREATE TABLE IF NOT EXISTS evento (
    quedada_id TEXT NOT NULL REFERENCES quedada(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('moderador', 'agente', 'plan_final', 'voto', 'reapertura', 'cierre', 'descartado')),
    ronda INTEGER NOT NULL,
    version_plan INTEGER NOT NULL,
    agente_id TEXT,
    payload_json TEXT NOT NULL,
    creado_el TEXT NOT NULL,
    PRIMARY KEY (quedada_id, seq)
  )`,
  `CREATE TABLE IF NOT EXISTS voto (
    quedada_id TEXT NOT NULL,
    agente_id TEXT NOT NULL,
    version_plan INTEGER NOT NULL,
    decision TEXT NOT NULL CHECK (decision IN ('si', 'no')),
    motivos_json TEXT NOT NULL DEFAULT '[]',
    comentario TEXT CHECK (comentario IS NULL OR length(comentario) <= 140),
    via TEXT NOT NULL CHECK (via IN ('enlace', 'mesa')),
    creado_el TEXT NOT NULL,
    PRIMARY KEY (quedada_id, agente_id, version_plan),
    FOREIGN KEY (quedada_id, agente_id) REFERENCES participante(quedada_id, agente_id) ON DELETE CASCADE
  )`,
];

const COLUMNAS_QUEDADA =
  'id, sabado, semilla, max_rondas, estado, version_plan, reaperturas, plan_final_json, motivo_cierre, rapida, creada_el, cerrada_el';

/** Definición vigente de `quedada` (CHECK de motivo_cierre ampliado con 'error_interno'). */
const CREATE_QUEDADA = (nombre: string) => `CREATE TABLE ${nombre} (
    id TEXT PRIMARY KEY,
    sabado TEXT NOT NULL,
    semilla INTEGER NOT NULL,
    max_rondas INTEGER NOT NULL,
    estado TEXT NOT NULL CHECK (estado IN ('negociando', 'esperando_aprobaciones', 'aprobada', 'sin_acuerdo', 'cancelada')),
    version_plan INTEGER NOT NULL DEFAULT 0,
    reaperturas INTEGER NOT NULL DEFAULT 0,
    plan_final_json TEXT,
    motivo_cierre TEXT CHECK (motivo_cierre IN ('acuerdo', 'votacion', 'sin_plan', 'sin_plan_reapertura', 'agente_no_responde', 'error_interno')),
    rapida INTEGER NOT NULL DEFAULT 0,
    creada_el TEXT NOT NULL,
    cerrada_el TEXT
  )`;

/**
 * Reconstruye `quedada` con el CHECK ampliado (procedimiento oficial de SQLite). Idempotente: si el SQL
 * ya contiene 'error_interno' no hace nada. foreign_keys va OFF (el DROP borraría en cascada los hijos).
 */
export function ampliarCheckMotivoCierre(db: DatabaseSync): void {
  const fila = db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'quedada'`).get() as
    | { sql: string }
    | undefined;
  if (!fila || fila.sql.includes('error_interno')) return;
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    db.exec('BEGIN');
    try {
      db.exec('DROP TABLE IF EXISTS quedada_nueva');
      db.exec(CREATE_QUEDADA('quedada_nueva'));
      db.exec(`INSERT INTO quedada_nueva (${COLUMNAS_QUEDADA}) SELECT ${COLUMNAS_QUEDADA} FROM quedada`);
      db.exec('DROP TABLE quedada');
      db.exec('ALTER TABLE quedada_nueva RENAME TO quedada');
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
  const rotas = db.prepare('PRAGMA foreign_key_check').all();
  if (rotas.length > 0) throw new Error('foreign_key_check no está vacío tras reconstruir quedada');
}

/** `openDb(':memory:')` en los tests; `openDb(path.join(config.dataDir, 'app.db'))` en el servidor. */
export function openDb(file: string): DatabaseSync {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  for (const sql of MIGRATIONS) db.exec(sql);
  ampliarCheckMotivoCierre(db);
  return db;
}
