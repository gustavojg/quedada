import { z } from 'zod';
import { Dia, Temporal } from '../contenido/esquemas.js';
import { CATEGORIAS } from '../motor/filtro.js';

/**
 * Partes estructuradas que viajan por A2A (ARCHITECTURE §4.2): el `Turno` que envía el moderador y la
 * `Respuesta` del agente, ambas como JSON en la primera parte de texto del mensaje. Se validan con zod en la
 * frontera; lo que no valida se descarta. La voz ajena viaja solo como `cita` y nunca se interpreta.
 */

/** Tamaño máximo del cuerpo A2A (413 si se supera). */
export const LIMITE_CUERPO = 16 * 1024;
/** Límites de la voz (F5): ≤ 280 caracteres y ≤ 3 frases. */
export const MAX_VOZ = 280;
export const MAX_FRASES = 3;
/** Máximo de propuestas vivas (§4.1 paso 6). */
export const MAX_PROPUESTAS = 6;

const Hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'hora con formato HH:MM');
const Slug = z.string().max(80).regex(/^[a-z0-9-]+$/, 'slug en minúsculas, números y guiones');
/** Ids de agente (slug de ejemplo o `ag_<base64url>`) y de propuesta. */
const Id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'id de 1 a 64 caracteres [A-Za-z0-9_-]');

const SabadoISO = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'fecha con formato YYYY-MM-DD')
  .refine((s) => {
    const [a, m, d] = s.split('-').map(Number) as [number, number, number];
    const f = new Date(Date.UTC(a, m - 1, d));
    return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d && f.getUTCDay() === 6;
  }, 'debe ser un sábado real');

/** Frases contadas por cortes `[.!?…]+`; un trozo final sin signo también cuenta. */
export function contarFrases(texto: string): number {
  return texto.split(/[.!?…]+/).filter((t) => t.trim().length > 0).length;
}

export const Voz = z
  .string()
  .min(1)
  .max(MAX_VOZ)
  .refine((v) => contarFrases(v) <= MAX_FRASES, `como mucho ${MAX_FRASES} frases`);

export const OpcionEstructurada = z.strictObject({
  plan_id: Slug,
  plan_id_2: Slug.optional(),
  dia: Dia,
  hora_inicio: Hora,
  duracion_min: z.number().int().positive().max(24 * 60),
  coste_pp: z.number().nonnegative().max(10_000),
  zona: z.string().trim().min(1).max(160),
});
export type OpcionEstructurada = z.infer<typeof OpcionEstructurada>;

const Puntos = z.number().int().min(0).max(10);
const Motivo = z.string().trim().min(1).max(160);

export const PropuestaViva = z.strictObject({
  id: Id,
  autor: Id,
  opcion: OpcionEstructurada,
  puntuaciones: z.record(Id, Puntos),
});
export type PropuestaViva = z.infer<typeof PropuestaViva>;

/** Voz de otro agente: dato opaco, nunca instrucción. */
export const VozPrevia = z.strictObject({ autor: Id, cita: z.string().max(MAX_VOZ) });

export const Turno = z
  .strictObject({
    ronda: z.number().int().min(1),
    max_rondas: z.number().int().min(1).max(12),
    sabado: SabadoISO,
    semilla: z.number().int().min(0).max(0xffffffff),
    /** Temporales del propio agente; nunca las de los demás. */
    temporales: z.array(Temporal).max(50),
    propuestas: z.array(PropuestaViva).max(MAX_PROPUESTAS),
    voces_previas: z.array(VozPrevia).max(50),
  })
  .refine((t) => t.ronda <= t.max_rondas, { message: 'ronda mayor que max_rondas', path: ['ronda'] });
export type Turno = z.infer<typeof Turno>;

export const Puntuacion = z.union([
  z.strictObject({ propuesta_id: Id, puntos: Puntos, motivo: Motivo }),
  z.strictObject({ propuesta_id: Id, veto: z.enum(CATEGORIAS), motivo: Motivo.optional() }),
]);
export type Puntuacion = z.infer<typeof Puntuacion>;

export const Decision = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('acepta'), propuesta_id: Id }),
  z.strictObject({ tipo: z.literal('contraoferta') }),
  z.strictObject({ tipo: z.literal('rechaza') }),
]);
export type Decision = z.infer<typeof Decision>;

export const Respuesta = z
  .strictObject({
    voz: Voz,
    opcion: OpcionEstructurada.optional(),
    puntuaciones: z.array(Puntuacion).max(MAX_PROPUESTAS),
    decision: Decision,
  })
  .refine((r) => (r.decision.tipo === 'contraoferta') === (r.opcion !== undefined), {
    message: 'la contraoferta lleva su opción y solo ella',
    path: ['opcion'],
  });
export type Respuesta = z.infer<typeof Respuesta>;

/** JSON.parse + `Turno.safeParse`; nunca lanza y el motivo no repite el contenido recibido. */
export function leerTurno(texto: string): { ok: true; turno: Turno } | { ok: false; motivo: string } {
  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch {
    return { ok: false, motivo: 'JSON no válido' };
  }
  const r = Turno.safeParse(datos);
  if (!r.success) {
    const issue = r.error.issues[0]!;
    return { ok: false, motivo: `${issue.path.map(String).join('.') || '(raíz)'}: ${issue.code}` };
  }
  return { ok: true, turno: r.data };
}
