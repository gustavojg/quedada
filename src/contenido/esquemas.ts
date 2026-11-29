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
  // `tipos` se compara con `Plan.tipo` en `motor/filtro.ts`; aún es texto libre, sin validar contra los tipos
  // del catálogo.
  z.strictObject({ tipo: z.literal('tipos_excluidos'), tipos: z.array(z.string().min(1)).min(1) }),
  z.strictObject({ tipo: z.literal('coste_max'), euros: z.number().nonnegative() }),
  z.strictObject({ tipo: z.literal('ambiente_obligatorio'), ambiente: Ambiente }),
]);
export type LineaRoja = z.infer<typeof LineaRoja>;

export const Interes = z.enum(['cultura', 'naturaleza', 'comida', 'deporte', 'fiesta', 'tranquilo']);
export type Interes = z.infer<typeof Interes>;

export const Tono = z.enum(['entusiasta', 'perezoso', 'ahorrador', 'aventurero', 'neutro']);
export type Tono = z.infer<typeof Tono>;

/** Límites de una voz de agente (ARCHITECTURE §4.2): ≤ 280 caracteres y ≤ 3 frases. */
export const MAX_VOZ = 280;
export const MAX_FRASES = 3;

/** Frases contadas por cortes `[.!?…]+`; un trozo final sin signo también cuenta. */
export function contarFrases(texto: string): number {
  return texto.split(/[.!?…]+/).filter((t) => t.trim().length > 0).length;
}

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

const Slug = z.string().regex(/^[a-z0-9-]+$/, 'slug en minúsculas, números y guiones');
const SlugTipo = z.string().regex(/^[a-z0-9_-]+$/, 'tipo en minúsculas, números, guiones o guiones bajos');

const FechaISO = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'fecha con formato YYYY-MM-DD')
  .refine((s) => {
    const [a, m, d] = s.split('-').map(Number) as [number, number, number];
    const f = new Date(Date.UTC(a, m - 1, d));
    return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
  }, 'fecha inexistente');

export const Dia = z.enum(['sabado', 'domingo']);
export type Dia = z.infer<typeof Dia>;

export const Plan = z
  .strictObject({
    id: Slug,
    nombre: z.string().trim().min(1).max(80),
    tipo: SlugTipo,
    intereses: z.array(Interes).min(1),
    zona: z.string().trim().min(1),
    como_llegar: z.string().trim().min(1),
    /** Desde Sol en transporte público. */
    trayecto_min: z.number().int().min(0).max(60),
    requiere_coche: z.literal(false),
    coste_pp: z.number().nonnegative(),
    duracion_min: z.number().int().positive(),
    horario: z.strictObject({ sabado: z.array(Franja), domingo: z.array(Franja) }),
    temporada: z
      .array(z.number().int().min(1).max(12))
      .min(1)
      .refine((ms) => new Set(ms).size === ms.length, 'meses repetidos'),
    ambiente: Ambiente,
    energia: z.number().int().min(1).max(3),
    plan_tipo: z.boolean(),
    en_casa: z.boolean(),
    url_oficial: z.url({ protocol: /^https$/, message: 'URL https' }).optional(),
    busqueda_sugerida: z.string().trim().min(1).optional(),
    revisado_el: FechaISO,
  })
  .superRefine((p, ctx) => {
    if (p.plan_tipo && p.en_casa)
      ctx.addIssue({ code: 'custom', path: ['en_casa'], message: 'un plan no puede ser plan_tipo y en_casa a la vez' });
    if (!p.plan_tipo && !p.en_casa && p.url_oficial === undefined)
      ctx.addIssue({ code: 'custom', path: ['url_oficial'], message: 'obligatoria si no es plan_tipo ni en_casa' });
    if (p.plan_tipo && p.busqueda_sugerida === undefined)
      ctx.addIssue({ code: 'custom', path: ['busqueda_sugerida'], message: 'obligatoria si es plan_tipo' });
  });
export type Plan = z.infer<typeof Plan>;

/**
 * Preferencias temporales de una quedada (tabla de F4 del PRD). Todas son duras (pasan por `motor/filtro.ts`)
 * salvo `energia_delta`, que solo cambia la puntuación. `excluir_tipo` usa `tipo_plan` porque `tipo` es el
 * discriminante.
 */
export const Temporal = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('excluir_opcion'), plan_id: Slug, dia: Dia, hora: Hora }),
  z.strictObject({ tipo: z.literal('coste_max'), euros: z.number().nonnegative() }),
  z.strictObject({ tipo: z.literal('trayecto_max'), minutos: z.number().int().nonnegative() }),
  z
    .strictObject({ tipo: z.literal('quitar_franja'), dia: Dia, desde: Hora, hasta: Hora })
    .refine((f) => f.desde < f.hasta, { message: '«desde» debe ser anterior a «hasta»', path: ['hasta'] }),
  z.strictObject({ tipo: z.literal('excluir_tipo'), tipo_plan: SlugTipo }),
  z.strictObject({ tipo: z.literal('energia_delta'), delta: z.union([z.literal(-1), z.literal(1)]) }),
]);
export type Temporal = z.infer<typeof Temporal>;

/** Situaciones de `content/voces/scripted.json` (ARCHITECTURE §3.1). */
export const SITUACIONES = ['apertura', 'puntua_alto', 'puntua_bajo', 'acepta', 'contraoferta', 'rechaza', 'cede', 'veto'] as const;
export type Situacion = (typeof SITUACIONES)[number];

/** Únicos huecos permitidos en una plantilla de voz. */
export const HUECOS = ['plan', 'muletilla', 'dia', 'hora'] as const;
export type Hueco = (typeof HUECOS)[number];

/** Sustituye cada `{hueco}` por su valor; los huecos desconocidos se dejan tal cual. */
export function rellenar(plantilla: string, valores: Record<Hueco, string>): string {
  return plantilla.replace(/\{([^{}]*)\}/g, (todo, h: string) => ((HUECOS as readonly string[]).includes(h) ? valores[h as Hueco] : todo));
}

/**
 * Peor caso razonable de cada hueco para validar las plantillas: el nombre de plan más largo que admite `Plan`
 * (80), una muletilla de 60 que es una frase exclamativa entera, el día más largo y una hora.
 */
const PEOR_CASO: Record<Hueco, string> = {
  plan: 'P'.repeat(80),
  muletilla: `¡${'m'.repeat(58)}!`,
  dia: 'domingo',
  hora: '23:59',
};

const Plantilla = z
  .string()
  .trim()
  .min(1)
  .superRefine((p, ctx) => {
    const desconocidos = [...p.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]!).filter((h) => !(HUECOS as readonly string[]).includes(h));
    if (desconocidos.length)
      ctx.addIssue({ code: 'custom', message: `hueco desconocido {${desconocidos[0]}}; solo ${HUECOS.map((h) => `{${h}}`).join(', ')}` });
    const lleno = rellenar(p, PEOR_CASO);
    if (lleno.length > MAX_VOZ)
      ctx.addIssue({ code: 'custom', message: `con los huecos en su peor caso ocupa ${lleno.length} caracteres (máx. ${MAX_VOZ})` });
    if (contarFrases(lleno) > MAX_FRASES)
      ctx.addIssue({ code: 'custom', message: `con los huecos rellenos tiene más de ${MAX_FRASES} frases` });
  });

const Plantillas = z.array(Plantilla).min(1, 'al menos una plantilla');

const PorTono = z.strictObject({
  entusiasta: Plantillas,
  perezoso: Plantillas,
  ahorrador: Plantillas,
  aventurero: Plantillas,
  neutro: Plantillas,
} satisfies Record<Tono, typeof Plantillas>);

/** `content/voces/scripted.json`: situación → tono → plantillas; todas las combinaciones obligatorias. */
export const Voces = z.strictObject({
  apertura: PorTono,
  puntua_alto: PorTono,
  puntua_bajo: PorTono,
  acepta: PorTono,
  contraoferta: PorTono,
  rechaza: PorTono,
  cede: PorTono,
  veto: PorTono,
} satisfies Record<Situacion, typeof PorTono>);
export type Voces = z.infer<typeof Voces>;
