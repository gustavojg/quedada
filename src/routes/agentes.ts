import { randomBytes } from 'node:crypto';
import { Hono, type Context } from 'hono';
import type { Deps } from '../app.js';
import { tiposDelCatalogo } from '../contenido/catalogo.js';
import { cargarCatalogo, cargarPersonas } from '../contenido/cargar.js';
import { Personalidad, Preferencias } from '../contenido/esquemas.js';
import type { AgenteResumen } from '../../web/src/lib/api.js';
import {
  ETIQUETA_LINEA_ROJA,
  INTERESES,
  MOTIVO,
  resumenPreferencias,
  TIPOS_LINEA_ROJA,
  validarAgente,
  type ErrorCampo,
} from '../../web/src/lib/agente.js';

/**
 * API de agentes (ARCHITECTURE §5.2): lista, ficha, crear, editar, borrar (solo propios) y restaurar (solo de
 * ejemplo), más las plantillas (`/api/plantillas`) y el catálogo de líneas rojas (`/api/lineas-rojas`) que usa
 * «Crear agente».
 *
 * La lista nunca expone preferencias, líneas rojas, tokens ni la personalidad entera (terquedad, muletillas):
 * solo un `resumen` en lenguaje de persona. La forma de la respuesta (AgenteResumen) vive en el cliente,
 * web/src/lib/api.ts, y se comparte desde allí; la validación, en web/src/lib/agente.ts (la misma que pinta el
 * formulario), con zod (`Personalidad`/`Preferencias`) detrás como red de seguridad.
 *
 * Borrar no toca las quedadas: `participante.agente_id` no tiene FK a `agente` (src/db.ts) y cada participante
 * lleva su persona congelada en `persona_json`, así que las quedadas pasadas no cambian.
 */

interface Fila {
  id: string;
  origen: 'ejemplo' | 'propio';
  plantilla: string | null;
  personalidad_json: string;
  preferencias_json: string;
}

const COLUMNAS = 'id, origen, plantilla, personalidad_json, preferencias_json';

function leer(deps: Deps, id: string): Fila | undefined {
  return deps.db.prepare(`SELECT ${COLUMNAS} FROM agente WHERE id = ?`).get(id) as Fila | undefined;
}

const ficha = (f: Fila) => ({
  id: f.id,
  origen: f.origen,
  plantilla: f.plantilla,
  personalidad: Personalidad.parse(JSON.parse(f.personalidad_json)),
  preferencias: Preferencias.parse(JSON.parse(f.preferencias_json)),
});

/** Ids de las personas de ejemplo sembradas. */
function idsDeEjemplo(deps: Deps): Set<string> {
  const filas = deps.db.prepare(`SELECT id FROM agente WHERE origen = 'ejemplo'`).all() as { id: string }[];
  return new Set(filas.map((f) => f.id));
}

/**
 * Lee y valida el cuerpo de POST/PUT: JSON roto, no objeto o con errores → `{errores}` (422). Devuelve la
 * personalidad y preferencias ya pasadas por zod.
 */
async function leerCuerpo(c: Context, deps: Deps) {
  let cuerpo: unknown;
  try {
    cuerpo = await c.req.json();
  } catch {
    return { errores: [{ campo: '(cuerpo)', motivo: 'JSON no válido.' }] satisfies ErrorCampo[] };
  }
  const v = validarAgente(cuerpo);
  if (!v.ok) return { errores: v.errores };
  const errores: ErrorCampo[] = [];
  if (v.valor.plantilla !== undefined && !idsDeEjemplo(deps).has(v.valor.plantilla)) errores.push({ campo: 'plantilla', motivo: MOTIVO.plantilla });
  // Red de seguridad: validarAgente y zod llevan las mismas reglas (web/src/lib/agente.test.ts).
  const p = Personalidad.safeParse(v.valor.personalidad);
  const q = Preferencias.safeParse(v.valor.preferencias);
  for (const [bloque, r] of [['personalidad', p], ['preferencias', q]] as const)
    if (!r.success) for (const i of r.error.issues) errores.push({ campo: [bloque, ...i.path.map(String)].join('.'), motivo: 'Valor no válido.' });
  if (errores.length || !p.success || !q.success) return { errores };
  return { plantilla: v.valor.plantilla ?? null, personalidad: p.data, preferencias: q.data };
}

export function agentesRoutes(deps: Deps): Hono {
  const app = new Hono();

  app.get('/', (c) => {
    const filas = deps.db
      .prepare(`SELECT ${COLUMNAS} FROM agente ORDER BY origen = 'propio', creado_el, id`)
      .all() as unknown as Fila[];
    const agentes: AgenteResumen[] = filas.map((f) => {
      const { personalidad: p, preferencias } = ficha(f);
      return { id: f.id, nombre: p.nombre, avatar: p.avatar, color: p.color, tono: p.tono, origen: f.origen, resumen: resumenPreferencias(preferencias) };
    });
    return c.json({ agentes });
  });

  app.post('/', async (c) => {
    const r = await leerCuerpo(c, deps);
    if ('errores' in r) return c.json(r.errores, 422);
    const id = `ag_${randomBytes(16).toString('base64url')}`;
    const ahora = deps.now().toISOString();
    deps.db
      .prepare(
        `INSERT INTO agente (id, origen, plantilla, personalidad_json, preferencias_json, token_version, creado_el, actualizado_el)
         VALUES (?, 'propio', ?, ?, ?, 1, ?, ?)`,
      )
      .run(id, r.plantilla, JSON.stringify(r.personalidad), JSON.stringify(r.preferencias), ahora, ahora);
    return c.json({ id }, 201);
  });

  app.get('/:id', (c) => {
    const f = leer(deps, c.req.param('id'));
    return f ? c.json(ficha(f)) : c.json({ error: 'not_found' }, 404);
  });

  app.put('/:id', async (c) => {
    const id = c.req.param('id');
    if (!leer(deps, id)) return c.json({ error: 'not_found' }, 404);
    const r = await leerCuerpo(c, deps);
    if ('errores' in r) return c.json(r.errores, 422);
    // origen, plantilla y token_version no cambian al editar.
    deps.db
      .prepare('UPDATE agente SET personalidad_json = ?, preferencias_json = ?, actualizado_el = ? WHERE id = ?')
      .run(JSON.stringify(r.personalidad), JSON.stringify(r.preferencias), deps.now().toISOString(), id);
    return c.json(ficha(leer(deps, id)!));
  });

  app.delete('/:id', (c) => {
    const f = leer(deps, c.req.param('id'));
    if (!f) return c.json({ error: 'not_found' }, 404);
    if (f.origen === 'ejemplo') return c.json({ error: 'ejemplo' }, 409);
    deps.db.prepare(`DELETE FROM agente WHERE id = ? AND origen = 'propio'`).run(f.id);
    return c.body(null, 204);
  });

  app.post('/:id/restaurar', (c) => {
    const f = leer(deps, c.req.param('id'));
    if (!f) return c.json({ error: 'not_found' }, 404);
    if (f.origen === 'propio') return c.json({ error: 'propio' }, 409);
    const original = cargarPersonas().find((p) => p.id === (f.plantilla ?? f.id));
    if (!original) return c.json({ error: 'not_found' }, 404);
    deps.db
      .prepare('UPDATE agente SET personalidad_json = ?, preferencias_json = ?, actualizado_el = ? WHERE id = ?')
      .run(JSON.stringify(original.personalidad), JSON.stringify(original.preferencias), deps.now().toISOString(), f.id);
    return c.json(ficha(leer(deps, f.id)!));
  });

  return app;
}

/** GET /api/plantillas: las personas de ejemplo (tal como están en la BD) para el paso 1 de «Crear agente». */
export function plantillasRoutes(deps: Deps): Hono {
  const app = new Hono();
  app.get('/', (c) => {
    const filas = deps.db
      .prepare(`SELECT ${COLUMNAS} FROM agente WHERE origen = 'ejemplo' ORDER BY creado_el, id`)
      .all() as unknown as Fila[];
    return c.json({ plantillas: filas.map((f) => (({ id, personalidad, preferencias }) => ({ id, personalidad, preferencias }))(ficha(f))) });
  });
  return app;
}

/** GET /api/lineas-rojas: tipos de línea roja con su etiqueta, intereses y tipos de plan del catálogo. */
export function lineasRojasRoutes(deps: Deps): Hono {
  const app = new Hono();
  const tipos_plan = tiposDelCatalogo(cargarCatalogo(deps.catalogoDir));
  app.get('/', (c) =>
    c.json({
      tipos: TIPOS_LINEA_ROJA.map((tipo) => ({ tipo, etiqueta: ETIQUETA_LINEA_ROJA[tipo] })),
      intereses: [...INTERESES],
      tipos_plan,
    }),
  );
  return app;
}
