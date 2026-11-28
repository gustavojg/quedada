import { z } from 'zod';

/** Esquemas del contenido versionado (`content/`), docs/ARCHITECTURE.md §3.1. */

const Hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'hora con formato HH:MM');

export const Franja = z
  .strictObject({ desde: Hora, hasta: Hora })
  .refine((f) => f.desde < f.hasta, { message: '«desde» debe ser anterior a «hasta»', path: ['hasta'] });
export type Franja = z.infer<typeof Franja>;

export const Ambiente = z.enum(['interior', 'exterior']);

export const LineaRoja = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('distancia_max'), minutos: z.number().int().positive() }),
  z.strictObject({ tipo: z.literal('sin_coche') }),
  // `tipos` es texto libre hasta que exista el catálogo de planes (`Plan.tipo`).
  z.strictObject({ tipo: z.literal('tipos_excluidos'), tipos: z.array(z.string().min(1)).min(1) }),
  z.strictObject({ tipo: z.literal('coste_max'), euros: z.number().nonnegative() }),
  z.strictObject({ tipo: z.literal('ambiente_obligatorio'), ambiente: Ambiente }),
]);
export type LineaRoja = z.infer<typeof LineaRoja>;

export const Interes = z.enum(['cultura', 'naturaleza', 'comida', 'deporte', 'fiesta', 'tranquilo']);
export type Interes = z.infer<typeof Interes>;

export const Tono = z.enum(['entusiasta', 'perezoso', 'ahorrador', 'aventurero', 'neutro']);
export type Tono = z.infer<typeof Tono>;

export const Personalidad = z.strictObject({
  nombre: z.string().trim().min(1).max(40),
  /** Id del SVG propio; que el fichero exista se valida en el corte de interfaz. */
  avatar: z.string().regex(/^[a-z0-9-]+$/, 'id de avatar en minúsculas, números y guiones'),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'color hex #RRGGBB'),
  tono: Tono,
  terquedad: z.number().int().min(1).max(5),
  muletillas: z.array(z.string().trim().min(1).max(60)).min(1).max(5),
});
export type Personalidad = z.infer<typeof Personalidad>;

export const Preferencias = z.strictObject({
  presupuesto_max: z.number().nonnegative(),
  intereses: z.array(Interes),
  energia: z.number().int().min(1).max(3),
  franjas: z.strictObject({ sabado: z.array(Franja), domingo: z.array(Franja) }),
  ambiente: z.enum(['interior', 'exterior', 'igual']),
  lineas_rojas: z.array(LineaRoja),
});
export type Preferencias = z.infer<typeof Preferencias>;

export const Persona = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/, 'id en minúsculas, números y guiones'),
  personalidad: Personalidad,
  preferencias: Preferencias,
});
export type Persona = z.infer<typeof Persona>;
