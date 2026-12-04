import type { OpcionEstructurada, Turno } from '../../a2a/mensajes.js';
import { cargarVoces } from '../../contenido/cargar.js';
import type { Persona, Voces } from '../../contenido/esquemas.js';
import type { Categoria } from '../../motor/filtro.js';
import { scripted } from './scripted.js';

/**
 * Proveedor de voz/decisión (ARCHITECTURE §4.3). Recibe solo lo que el cerebro ya ha permitido: no decide qué
 * es válido, solo elige entre lo permitido y escribe la voz. MVP: solo `scripted`.
 */

/** Una opción ya filtrada por el cerebro, con el nombre para la voz y su puntuación propia. */
export type OpcionNombrada = { opcion: OpcionEstructurada; nombre: string; puntos: number };

export type Permitidas = {
  /** Apertura (ronda 1 sin propuestas vivas): las 1-2 opciones de mejor puntuación propia. */
  aperturas: OpcionNombrada[];
  /** Mejor propuesta viva ajena si llega al umbral; si existe, es lo único que se puede elegir. */
  aceptable: (OpcionNombrada & { propuesta_id: string }) | null;
  /** Contraofertas que pasan el filtro propio (cambio de día u hora, mismo tipo o combinación). */
  contraofertas: OpcionNombrada[];
  /** Propuestas ajenas vetadas, con la categoría del filtro que violan. */
  vetos: { propuesta_id: string; categoria: Categoria; nombre: string }[];
  /** Mejor propuesta ajena no vetada (solo para la voz). */
  mejor: { propuesta_id: string; nombre: string; puntos: number } | null;
};

export type Eleccion =
  | { tipo: 'apertura'; opcion: OpcionNombrada }
  | { tipo: 'acepta'; propuesta_id: string }
  | { tipo: 'contraoferta'; opcion: OpcionNombrada }
  | { tipo: 'rechaza' };

export interface Proveedor {
  decide(turno: Turno, permitidas: Permitidas, persona: Persona, prng: () => number): { eleccion: Eleccion; voz: string };
}

/**
 * Proveedor por nombre (`config.llmProvider`). Cualquier valor distinto de `scripted` avisa por `avisar` y usa
 * `scripted`: los adaptadores `ollama`/`claude-cli` son post-MVP y se enchufan aquí (y el aviso, en `log.ts`
 * cuando exista).
 */
export function crearProveedor(
  nombre: string,
  avisar: (msg: string) => void = console.warn,
  voces: Voces = cargarVoces(),
): Proveedor {
  if (nombre !== 'scripted')
    avisar(`LLM_PROVIDER «${nombre}» no está disponible en el MVP: se usa «scripted».`);
  return scripted(voces);
}
