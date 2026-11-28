import type { DatabaseSync } from 'node:sqlite';
import type { Persona } from './esquemas.js';

/**
 * Siembra en `agente` las personas de ejemplo que falten (INSERT OR IGNORE por id).
 * Idempotente: nunca toca filas existentes, aunque estén editadas.
 */
export function sembrarPersonas(db: DatabaseSync, personas: Persona[], now: Date): void {
  const iso = now.toISOString();
  const insertar = db.prepare(
    `INSERT OR IGNORE INTO agente
       (id, origen, plantilla, personalidad_json, preferencias_json, token_version, creado_el, actualizado_el)
     VALUES (?, 'ejemplo', ?, ?, ?, 1, ?, ?)`,
  );
  for (const p of personas) {
    insertar.run(p.id, p.id, JSON.stringify(p.personalidad), JSON.stringify(p.preferencias), iso, iso);
  }
}
