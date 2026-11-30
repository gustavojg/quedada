import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { Personalidad } from '../contenido/esquemas.js';
import type { AgenteResumen } from '../../web/src/lib/api.js';

/**
 * API de agentes (ARCHITECTURE §5.2). De momento solo la lista para elegir quién va a la mesa; el resto de
 * rutas (crear, editar, restaurar, borrar) llega con el corte «Mi propio agente» y se añade aquí.
 * Nunca expone preferencias, líneas rojas, tokens ni la personalidad entera (terquedad, muletillas).
 * La forma de la respuesta (AgenteResumen) vive en el cliente, web/src/lib/api.ts, y se comparte desde allí.
 */

export function agentesRoutes(deps: Deps): Hono {
  const app = new Hono();

  app.get('/', (c) => {
    const filas = deps.db
      .prepare(`SELECT id, origen, personalidad_json FROM agente ORDER BY origen = 'propio', creado_el, id`)
      .all() as { id: string; origen: 'ejemplo' | 'propio'; personalidad_json: string }[];
    const agentes: AgenteResumen[] = filas.map((f) => {
      const p = Personalidad.parse(JSON.parse(f.personalidad_json));
      return { id: f.id, nombre: p.nombre, avatar: p.avatar, color: p.color, tono: p.tono, origen: f.origen };
    });
    return c.json({ agentes });
  });

  return app;
}
