/**
 * Aprobación del plan final (ADR 0004), módulo PURO: sin React ni Next. Motivos del «No me vale» con su
 * etiqueta (docs/design/mockups/aprobar-id.html), validación del voto, textos de las preferencias temporales y
 * los enlaces de aprobación guardados en sessionStorage (el `Storage` llega por parámetro).
 *
 * Los tokens solo existen en la respuesta de POST /api/quedadas/<id>/enlaces y, mientras la quedada espera
 * votos, en el sessionStorage de quien la organiza: nunca en el estado de la mesa, en SSE ni en `evento`.
 */
import type { Dia } from './mesa-estado.js';

/** Motivos de rechazo: valor de la API (src/motor/rechazo.ts) y etiqueta literal del mockup. */
export const MOTIVOS = [
  { valor: 'muy_caro', etiqueta: 'Es muy caro' },
  { valor: 'lejos', etiqueta: 'Me pilla lejos' },
  { valor: 'no_puedo_dia_hora', etiqueta: 'Ese día u hora no puedo' },
  { valor: 'tipo_plan', etiqueta: 'No me apetece ese tipo de plan' },
  { valor: 'demasiado_movido', etiqueta: 'Demasiado movido' },
  { valor: 'demasiado_tranquilo', etiqueta: 'Demasiado tranquilo' },
  { valor: 'otro', etiqueta: 'Otro motivo' },
] as const;
export type Motivo = (typeof MOTIVOS)[number]['valor'];

export const MAX_COMENTARIO = 140;
export const MAX_REAPERTURAS = 2;

export const TEXTO_SIN_MOTIVO = 'Marca al menos un motivo.';
export const TEXTO_COMENTARIO_LARGO = `El comentario no puede pasar de ${MAX_COMENTARIO} caracteres.`;
export const TEXTO_LIMITE = 'Ya se ha renegociado dos veces: solo queda decir si te vale.';

/** Caracteres como los cuenta el servidor (`[...s].length`): un emoji cuenta uno. */
const largo = (s: string) => [...s].length;

/** Error del voto para mostrar, o null si vale. */
export function validarVoto(decision: 'si' | 'no', motivos: readonly string[], comentario: string | null): string | null {
  if (decision === 'no' && motivos.length === 0) return TEXTO_SIN_MOTIVO;
  if (comentario !== null && largo(comentario) > MAX_COMENTARIO) return TEXTO_COMENTARIO_LARGO;
  return null;
}

/** «15 de 140 caracteres». */
export function contador(texto: string): string {
  return `${largo(texto)} de ${MAX_COMENTARIO} caracteres`;
}

/** Preferencia temporal de una quedada (src/contenido/esquemas.ts, `Temporal`). */
export type Temporal =
  | { tipo: 'excluir_opcion'; plan_id: string; dia: Dia; hora: string }
  | { tipo: 'coste_max'; euros: number }
  | { tipo: 'trayecto_max'; minutos: number }
  | { tipo: 'quitar_franja'; dia: Dia; desde: string; hasta: string }
  | { tipo: 'excluir_tipo'; tipo_plan: string }
  | { tipo: 'energia_delta'; delta: -1 | 1 };

const EUROS = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });

/** «Hoy: máx. 14 €»: lo que el agente lleva solo para esta quedada tras un «no me vale». */
export function textoTemporal(t: Temporal): string {
  switch (t.tipo) {
    case 'coste_max':
      return `Hoy: máx. ${EUROS.format(t.euros)} €`;
    case 'trayecto_max':
      return `Hoy: trayecto máx. ${t.minutos} min`;
    case 'quitar_franja':
      return `Hoy: sin ${t.desde} a ${t.hasta}`;
    case 'excluir_tipo':
      return `Hoy: sin ${t.tipo_plan}`;
    case 'energia_delta':
      return t.delta < 0 ? 'Hoy: plan más tranquilo' : 'Hoy: plan más movido';
    default:
      return 'Hoy: sin ese plan';
  }
}

const DIA_MINUSCULA: Record<Dia, string> = { sabado: 'sábado', domingo: 'domingo' };

/** Lista en castellano: «A», «A y B», «A, B y C». */
function lista(nombres: string[]): string {
  if (nombres.length <= 1) return nombres.join('');
  return `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`;
}

interface QuedadaVotos {
  votos: readonly { agente_id: string; decision: 'si' | 'no' }[];
  participantes: readonly { agente_id: string; nombre: string; orden: number }[];
}

/** «Lucía y Dani ya han dicho que les vale. Falta tu voto para cerrar el sábado.» (sin votos: «…cerrar el plan.»). */
export function fraseFalta(q: QuedadaVotos | null, agente_id: string, dia: Dia): string {
  const si = new Set((q?.votos ?? []).filter((v) => v.decision === 'si' && v.agente_id !== agente_id).map((v) => v.agente_id));
  const nombres = [...(q?.participantes ?? [])].sort((a, b) => a.orden - b.orden).filter((p) => si.has(p.agente_id)).map((p) => p.nombre);
  if (nombres.length === 0) return 'Falta tu voto para cerrar el plan.';
  const verbo = nombres.length === 1 ? 'ya ha dicho que le vale' : 'ya han dicho que les vale';
  return `${lista(nombres)} ${verbo}. Falta tu voto para cerrar el ${DIA_MINUSCULA[dia] ?? 'plan'}.`;
}

// --- Enlaces de aprobación en sessionStorage ---

export interface Enlace {
  agente_id: string;
  nombre: string;
  url: string;
}

export const claveEnlaces = (id: string): string => `quedada:enlaces:${id}`;

const esEnlace = (x: unknown): x is Enlace =>
  typeof x === 'object' &&
  x !== null &&
  typeof (x as Enlace).agente_id === 'string' &&
  typeof (x as Enlace).nombre === 'string' &&
  typeof (x as Enlace).url === 'string';

/** Guarda los enlaces de la quedada. Si el almacén falla (modo privado, cuota), no pasa nada: se pueden regenerar. */
export function guardarEnlaces(storage: Storage, id: string, enlaces: readonly Enlace[]): void {
  try {
    storage.setItem(claveEnlaces(id), JSON.stringify(enlaces.map(({ agente_id, nombre, url }) => ({ agente_id, nombre, url }))));
  } catch {
    // Sin almacén, los enlaces solo viven en la pantalla.
  }
}

/** Los enlaces guardados, o null si no hay (o lo guardado no tiene la forma esperada). */
export function leerEnlaces(storage: Storage, id: string): Enlace[] | null {
  try {
    const crudo = storage.getItem(claveEnlaces(id));
    if (crudo === null) return null;
    const datos = JSON.parse(crudo) as unknown;
    return Array.isArray(datos) && datos.every(esEnlace) ? datos : null;
  } catch {
    return null;
  }
}

export function borrarEnlaces(storage: Storage, id: string): void {
  try {
    storage.removeItem(claveEnlaces(id));
  } catch {
    // Nada que borrar.
  }
}
