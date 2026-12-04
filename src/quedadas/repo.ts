import type { DatabaseSync } from 'node:sqlite';
import { Personalidad, Preferencias, Temporal, type Persona } from '../contenido/esquemas.js';

/**
 * Acceso a BD de quedadas, participantes y eventos (ARCHITECTURE §3.2), sin ORM. Las tablas las crea
 * `src/db.ts`. `persona_json` se congela al crear la quedada: editar o borrar el agente después no cambia
 * la negociación ni el historial.
 */

export type EstadoQuedada = 'negociando' | 'esperando_aprobaciones' | 'aprobada' | 'sin_acuerdo' | 'cancelada';
export type MotivoCierre = 'acuerdo' | 'votacion' | 'sin_plan' | 'sin_plan_reapertura' | 'agente_no_responde' | 'error_interno';
export type TipoEvento = 'moderador' | 'agente' | 'plan_final' | 'voto' | 'reapertura' | 'cierre' | 'descartado';

export interface Quedada {
  id: string;
  sabado: string;
  semilla: number;
  max_rondas: number;
  estado: EstadoQuedada;
  version_plan: number;
  reaperturas: number;
  plan_final: unknown;
  motivo_cierre: MotivoCierre | null;
  rapida: boolean;
  creada_el: string;
  cerrada_el: string | null;
}

export interface Participante {
  quedada_id: string;
  agente_id: string;
  orden: number;
  local: boolean;
  persona: Persona;
  temporales: Temporal[];
}

/** Fila de `evento`. `payload` se guarda como JSON y nunca lleva tokens. */
export interface Evento {
  quedada_id: string;
  seq: number;
  tipo: TipoEvento;
  ronda: number;
  version_plan: number;
  agente_id: string | null;
  payload: unknown;
  creado_el: string;
}

type FilaQuedada = Omit<Quedada, 'plan_final' | 'rapida'> & { plan_final_json: string | null; rapida: number };

export function crearQuedada(
  db: DatabaseSync,
  q: { id: string; sabado: string; semilla: number; maxRondas: number; rapida: boolean; now: Date; participantes: string[] },
): void {
  const leer = db.prepare('SELECT personalidad_json, preferencias_json FROM agente WHERE id = ?');
  const personas: Persona[] = q.participantes.map((id) => {
    const fila = leer.get(id) as { personalidad_json: string; preferencias_json: string } | undefined;
    if (!fila) throw new Error(`agente ${id}: no existe`);
    return {
      id,
      personalidad: Personalidad.parse(JSON.parse(fila.personalidad_json)),
      preferencias: Preferencias.parse(JSON.parse(fila.preferencias_json)),
    };
  });
  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO quedada (id, sabado, semilla, max_rondas, estado, rapida, creada_el)
       VALUES (?, ?, ?, ?, 'negociando', ?, ?)`,
    ).run(q.id, q.sabado, q.semilla, q.maxRondas, q.rapida ? 1 : 0, q.now.toISOString());
    const ins = db.prepare(
      `INSERT INTO participante (quedada_id, agente_id, orden, local, persona_json) VALUES (?, ?, ?, 1, ?)`,
    );
    personas.forEach((p, orden) => ins.run(q.id, p.id, orden, JSON.stringify(p)));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

const deFila = (f: FilaQuedada): Quedada => {
  const { plan_final_json, rapida, ...resto } = f;
  return { ...resto, rapida: rapida === 1, plan_final: plan_final_json === null ? null : (JSON.parse(plan_final_json) as unknown) };
};

export function leerQuedada(db: DatabaseSync, id: string): Quedada | null {
  const f = db
    .prepare(
      `SELECT id, sabado, semilla, max_rondas, estado, version_plan, reaperturas, plan_final_json, motivo_cierre,
              rapida, creada_el, cerrada_el
       FROM quedada WHERE id = ?`,
    )
    .get(id) as FilaQuedada | undefined;
  return f ? deFila(f) : null;
}

/** Ids de las quedadas en un estado, en orden de creación. */
export function quedadasEnEstado(db: DatabaseSync, estado: EstadoQuedada): string[] {
  const filas = db.prepare('SELECT id FROM quedada WHERE estado = ? ORDER BY creada_el, id').all(estado) as { id: string }[];
  return filas.map((f) => f.id);
}

/** Fila del historial (`GET /api/quedadas`): solo lo que pinta la lista, sin persona, tokens ni votos. */
export interface FilaHistorial {
  id: string;
  sabado: string;
  estado: EstadoQuedada;
  motivo_cierre: MotivoCierre | null;
  rapida: boolean;
  creada_el: string;
  max_rondas: number;
  /**
   * Ronda a la que llegó la versión vigente (eventos tras la última reapertura). Es la mayor y no la del último
   * evento literal porque los `voto` y el `cierre` de la aprobación van con ronda 0.
   */
  rondas: number;
  participantes: { agente_id: string; nombre: string; avatar: string; color: string; orden: number }[];
  plan: { nombre: string; dia: string; fecha: string; hora_inicio: string; coste_pp: number; zona: string; motivo: string } | null;
}

/** Todas las quedadas, de la más reciente a la más antigua (`creada_el` y, si empatan, id), para el historial. */
export function listarQuedadas(db: DatabaseSync): FilaHistorial[] {
  const filas = db
    .prepare(
      `SELECT q.id, q.sabado, q.estado, q.motivo_cierre, q.rapida, q.creada_el, q.max_rondas, q.plan_final_json,
              (SELECT MAX(e.ronda) FROM evento e
                WHERE e.quedada_id = q.id
                  AND e.seq > COALESCE((SELECT MAX(r.seq) FROM evento r WHERE r.quedada_id = q.id AND r.tipo = 'reapertura'), 0)) AS rondas
       FROM quedada q ORDER BY q.creada_el DESC, q.id DESC`,
    )
    .all() as (Omit<FilaHistorial, 'rapida' | 'rondas' | 'participantes' | 'plan'> & {
    rapida: number;
    rondas: number | null;
    plan_final_json: string | null;
  })[];
  const leerParticipantes = db.prepare(
    `SELECT agente_id, orden, json_extract(persona_json, '$.personalidad.nombre') AS nombre,
            json_extract(persona_json, '$.personalidad.avatar') AS avatar, json_extract(persona_json, '$.personalidad.color') AS color
     FROM participante WHERE quedada_id = ? ORDER BY orden, agente_id`,
  );
  return filas.map(({ plan_final_json, rapida, rondas, ...f }) => {
    const p = plan_final_json === null ? null : (JSON.parse(plan_final_json) as Record<string, unknown>);
    const participantes = (leerParticipantes.all(f.id) as FilaHistorial['participantes']).map((x) => ({
      agente_id: x.agente_id,
      nombre: x.nombre,
      avatar: x.avatar,
      color: x.color,
      orden: x.orden,
    }));
    return {
      ...f,
      rapida: rapida === 1,
      rondas: rondas ?? 0,
      participantes,
      plan: p && {
        nombre: String(p.nombre),
        dia: String(p.dia),
        fecha: String(p.fecha),
        hora_inicio: String(p.hora_inicio),
        coste_pp: Number(p.coste_pp),
        zona: String(p.zona),
        motivo: String(p.motivo),
      },
    };
  });
}

export function listarParticipantes(db: DatabaseSync, quedadaId: string): Participante[] {
  const filas = db
    .prepare(
      `SELECT quedada_id, agente_id, orden, local, persona_json, temporales_json
       FROM participante WHERE quedada_id = ? ORDER BY orden, agente_id`,
    )
    .all(quedadaId) as {
    quedada_id: string;
    agente_id: string;
    orden: number;
    local: number;
    persona_json: string;
    temporales_json: string;
  }[];
  return filas.map((f) => ({
    quedada_id: f.quedada_id,
    agente_id: f.agente_id,
    orden: f.orden,
    local: f.local === 1,
    persona: JSON.parse(f.persona_json) as Persona,
    temporales: (JSON.parse(f.temporales_json) as unknown[]).map((t) => Temporal.parse(t)),
  }));
}

export interface CambioEstado {
  estado?: EstadoQuedada;
  motivo_cierre?: MotivoCierre | null;
  plan_final?: unknown;
  version_plan?: number;
  reaperturas?: number;
  cerrada_el?: string | null;
}

/** Actualiza solo los campos presentes. */
export function actualizarEstado(db: DatabaseSync, id: string, cambio: CambioEstado): void {
  const sets: string[] = [];
  const vals: (string | number | null)[] = [];
  const poner = (col: string, v: string | number | null) => {
    sets.push(`${col} = ?`);
    vals.push(v);
  };
  if (cambio.estado !== undefined) poner('estado', cambio.estado);
  if (cambio.motivo_cierre !== undefined) poner('motivo_cierre', cambio.motivo_cierre);
  if (cambio.plan_final !== undefined) poner('plan_final_json', cambio.plan_final === null ? null : JSON.stringify(cambio.plan_final));
  if (cambio.version_plan !== undefined) poner('version_plan', cambio.version_plan);
  if (cambio.reaperturas !== undefined) poner('reaperturas', cambio.reaperturas);
  if (cambio.cerrada_el !== undefined) poner('cerrada_el', cambio.cerrada_el);
  if (sets.length === 0) return;
  db.prepare(`UPDATE quedada SET ${sets.join(', ')} WHERE id = ?`).run(...vals, id);
}

type FilaEvento = Omit<Evento, 'payload'> & { payload_json: string };

/** Eventos con `seq > desde`, en orden de `seq`. */
export function eventosDesde(db: DatabaseSync, quedadaId: string, desde: number): Evento[] {
  const filas = db
    .prepare(
      `SELECT quedada_id, seq, tipo, ronda, version_plan, agente_id, payload_json, creado_el
       FROM evento WHERE quedada_id = ? AND seq > ? ORDER BY seq`,
    )
    .all(quedadaId, desde) as FilaEvento[];
  return filas.map(({ payload_json, ...e }) => ({ ...e, payload: JSON.parse(payload_json) as unknown }));
}

/** `token_version` vigente del agente (1 si ya no existe: el agente responderá 401). */
export function versionToken(db: DatabaseSync, agenteId: string): number {
  const f = db.prepare('SELECT token_version FROM agente WHERE id = ?').get(agenteId) as { token_version: number } | undefined;
  return f?.token_version ?? 1;
}

/**
 * Mayor `seq` de lo anterior a la negociación de `version` (0 si no hay): base de la negociación. Cuenta los
 * eventos de versiones anteriores y los `voto` y `reapertura` de la propia `version` (los votos sobre el plan
 * `version` que la reabrieron van antes que la renegociación, con el mismo `version_plan`).
 */
export function ultimoSeqAntesDe(db: DatabaseSync, quedadaId: string, version: number): number {
  const f = db
    .prepare(
      `SELECT COALESCE(MAX(seq), 0) AS n FROM evento
       WHERE quedada_id = ? AND (version_plan < ? OR (version_plan = ? AND tipo IN ('voto', 'reapertura')))`,
    )
    .get(quedadaId, version, version) as { n: number };
  return f.n;
}

/** Mayor `seq` de la quedada (0 si no hay eventos). */
export function ultimoSeq(db: DatabaseSync, quedadaId: string): number {
  const f = db.prepare('SELECT COALESCE(MAX(seq), 0) AS n FROM evento WHERE quedada_id = ?').get(quedadaId) as { n: number };
  return f.n;
}

// --- Enlaces de aprobación (ADR 0004): solo el hash SHA-256 del token, nunca el token. ---

export interface TokenParticipante {
  agente_id: string;
  token_hash: string | null;
  token_emitido_el: string | null;
}

export function leerTokens(db: DatabaseSync, quedadaId: string): TokenParticipante[] {
  return db
    .prepare('SELECT agente_id, token_hash, token_emitido_el FROM participante WHERE quedada_id = ? ORDER BY orden, agente_id')
    .all(quedadaId) as unknown as TokenParticipante[];
}

/** Sobrescribe el hash del participante (regenerar invalida el anterior). */
export function guardarTokenHash(db: DatabaseSync, quedadaId: string, agenteId: string, hash: string, emitidoEl: string): void {
  db.prepare('UPDATE participante SET token_hash = ?, token_emitido_el = ? WHERE quedada_id = ? AND agente_id = ?').run(
    hash,
    emitidoEl,
    quedadaId,
    agenteId,
  );
}

/** Anula todos los enlaces de la quedada (al cerrarla). */
export function anularTokens(db: DatabaseSync, quedadaId: string): void {
  db.prepare('UPDATE participante SET token_hash = NULL, token_emitido_el = NULL WHERE quedada_id = ?').run(quedadaId);
}

// --- Votos ---

export type Decision = 'si' | 'no';
export type ViaVoto = 'enlace' | 'mesa';

export interface Voto {
  quedada_id: string;
  agente_id: string;
  version_plan: number;
  decision: Decision;
  motivos: string[];
  /** Privado: no va a ningún agente, a `evento` ni a la API de la mesa. */
  comentario: string | null;
  via: ViaVoto;
  creado_el: string;
}

export function leerVotos(db: DatabaseSync, quedadaId: string, versionPlan: number): Voto[] {
  const filas = db
    .prepare(
      `SELECT quedada_id, agente_id, version_plan, decision, motivos_json, comentario, via, creado_el
       FROM voto WHERE quedada_id = ? AND version_plan = ? ORDER BY creado_el, agente_id`,
    )
    .all(quedadaId, versionPlan) as (Omit<Voto, 'motivos'> & { motivos_json: string })[];
  return filas.map(({ motivos_json, ...v }) => ({ ...v, motivos: JSON.parse(motivos_json) as string[] }));
}

/** Inserta el voto; false si ya había uno de ese agente para esa versión (PK). */
export function guardarVoto(db: DatabaseSync, v: Voto): boolean {
  const r = db
    .prepare(
      `INSERT INTO voto (quedada_id, agente_id, version_plan, decision, motivos_json, comentario, via, creado_el)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(quedada_id, agente_id, version_plan) DO NOTHING`,
    )
    .run(v.quedada_id, v.agente_id, v.version_plan, v.decision, JSON.stringify(v.motivos), v.comentario, v.via, v.creado_el);
  return Number(r.changes) === 1;
}

/** Añade temporales a las del participante, sin duplicar las que ya tiene. */
export function anadirTemporales(db: DatabaseSync, quedadaId: string, agenteId: string, nuevas: Temporal[]): Temporal[] {
  const f = db.prepare('SELECT temporales_json FROM participante WHERE quedada_id = ? AND agente_id = ?').get(quedadaId, agenteId) as
    | { temporales_json: string }
    | undefined;
  if (!f) throw new Error('participante inexistente');
  const actuales = (JSON.parse(f.temporales_json) as unknown[]).map((t) => Temporal.parse(t));
  const vistas = new Set(actuales.map((t) => JSON.stringify(t)));
  const todas = [...actuales, ...nuevas.filter((t) => !vistas.has(JSON.stringify(t)))];
  db.prepare('UPDATE participante SET temporales_json = ? WHERE quedada_id = ? AND agente_id = ?').run(JSON.stringify(todas), quedadaId, agenteId);
  return todas;
}

/** Inserción idempotente por PK `(quedada_id, seq)`: true si la fila es nueva. */
export function insertarEvento(db: DatabaseSync, ev: Evento): boolean {
  const r = db
    .prepare(
      `INSERT INTO evento (quedada_id, seq, tipo, ronda, version_plan, agente_id, payload_json, creado_el)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(quedada_id, seq) DO NOTHING`,
    )
    .run(ev.quedada_id, ev.seq, ev.tipo, ev.ronda, ev.version_plan, ev.agente_id, JSON.stringify(ev.payload), ev.creado_el);
  return Number(r.changes) === 1;
}
