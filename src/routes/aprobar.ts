import { Hono, type Context } from 'hono';
import type { Deps } from '../app.js';
import type { Fetch } from '../a2a/cliente.js';
import { cargarCatalogo } from '../contenido/cargar.js';
import { CuerpoVoto, MAX_REAPERTURAS, resolverToken } from '../quedadas/aprobacion.js';
import { leerQuedada, leerVotos, type Participante } from '../quedadas/repo.js';
import { leerCuerpo, responderVoto } from './quedadas.js';

/**
 * API de `/aprobar/<id>` (ADR 0004): el token llega en `Authorization: Bearer <token>`, nunca en la ruta ni en la
 * query. Sin token o con uno que no vale (manipulado, caducado, de otra quedada o con la quedada cerrada) la
 * respuesta es siempre la misma, 401 «Enlace no válido», sin datos del plan. El logger solo registra el patrón
 * de ruta: ni cabeceras ni cuerpos.
 */

const NO_VALIDO = { error: 'Enlace no válido' } as const;

/** Token del `Authorization: Bearer <token>`; null si falta o tiene otra forma. */
function bearer(c: Context): string | null {
  const m = /^Bearer ([A-Za-z0-9_-]{1,256})$/.exec(c.req.header('authorization') ?? '');
  return m ? m[1]! : null;
}

export function aprobarRoutes(deps: Deps, fetch: Fetch): Hono {
  const app = new Hono();
  const catalogo = cargarCatalogo(deps.catalogoDir);

  app.use('*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
  });

  const participanteDe = (c: Context): Participante | null => resolverToken(deps.db, c.req.param('id')!, bearer(c), deps.now());

  app.get('/:id', (c) => {
    const p = participanteDe(c);
    if (!p) return c.json(NO_VALIDO, 401);
    const q = leerQuedada(deps.db, p.quedada_id)!;
    return c.json({
      id: q.id,
      estado: q.estado,
      version_plan: q.version_plan,
      reaperturas: q.reaperturas,
      puede_rechazar: q.reaperturas < MAX_REAPERTURAS,
      // Negociando: la UI dice «Se está renegociando».
      plan: q.estado === 'negociando' ? null : q.plan_final,
      participante: { agente_id: p.agente_id, nombre: p.persona.personalidad.nombre, avatar: p.persona.personalidad.avatar },
      ya_voto: leerVotos(deps.db, q.id, q.version_plan).some((v) => v.agente_id === p.agente_id),
    });
  });

  app.post('/:id/voto', async (c) => {
    // El token se comprueba antes de leer el cuerpo: sin enlace válido no se procesa nada.
    const p = participanteDe(c);
    if (!p) return c.json(NO_VALIDO, 401);
    const r = await leerCuerpo(c, CuerpoVoto);
    if (!r.ok) return r.res;
    const { decision, motivos, comentario } = r.datos;
    return responderVoto(c, deps, fetch, catalogo, { quedadaId: p.quedada_id, agenteId: p.agente_id, decision, motivos, comentario, via: 'enlace' });
  });

  return app;
}
