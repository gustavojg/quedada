import { randomUUID } from 'node:crypto';
import { A2A_VERSION_HEADER, Role, type Message } from '@a2a-js/sdk';
import {
  DefaultRequestHandler,
  InMemoryTaskStore,
  JsonRpcTransportHandler,
  ServerCallContext,
  validateVersion,
  type AgentExecutor,
  type User,
} from '@a2a-js/sdk/server';
import { LegacyJsonRpcTransportHandler } from '@a2a-js/sdk/compat/v0_3/server';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { Deps } from '../app.js';
import { Personalidad } from '../contenido/esquemas.js';
import { construirCard, construirCardSdk } from './card.js';
import { LIMITE_CUERPO } from './mensajes.js';
import { verificarToken } from './tokens.js';

/**
 * Agentes A2A locales bajo `/agents/:id/` (ADR 0002, docs/spike-a2a.md).
 * Se usa el núcleo del SDK oficial (`DefaultRequestHandler` + `JsonRpcTransportHandler`, sin Express) y Hono
 * solo hace de transporte: autenticación Bearer, límite de 16 KB y parseo del cuerpo.
 * Versión del protocolo como en el adaptador Express del SDK: `A2A-Version` ausente o «0.3» → v0.3
 * (`message/send`); «1.0» → v1.0 (`SendMessage`). Nunca se registran cabeceras, cuerpos ni tokens.
 */

export { LIMITE_CUERPO };
/** Texto fijo del spike: el proveedor de voz/decisión llega en el corte 1. */
export const RESPUESTA_FIJA = 'Recibido. Estoy pensando mi propuesta.';

const usuarioModerador: User = { isAuthenticated: true, userName: 'moderador' };

/** Ejecutor mínimo: responde a cada turno con un mensaje de texto fijo (sin tarea). */
const ejecutorFijo: AgentExecutor = {
  async execute(ctx, bus) {
    const respuesta: Message = {
      messageId: randomUUID(),
      contextId: ctx.contextId,
      taskId: '',
      role: Role.ROLE_AGENT,
      parts: [{ content: { $case: 'text', value: RESPUESTA_FIJA }, metadata: undefined, filename: '', mediaType: 'text/plain' }],
      metadata: undefined,
      extensions: [],
      referenceTaskIds: [],
    };
    bus.publish({ kind: 'message', data: respuesta });
    bus.finished();
  },
  async cancelTask() {},
};

type ErrorRpc = { jsonrpc: '2.0'; id: null; error: { code: number; message: string } };
const errorRpc = (code: number, message: string): ErrorRpc => ({ jsonrpc: '2.0', id: null, error: { code, message } });

function noAutorizado(c: Context) {
  c.header('WWW-Authenticate', 'Bearer');
  return c.json(errorRpc(-32001, 'No autorizado'), 401);
}

function leerPersonalidad(deps: Deps, id: string) {
  const fila = deps.db.prepare('SELECT personalidad_json FROM agente WHERE id = ?').get(id) as
    | { personalidad_json: string }
    | undefined;
  if (!fila) return null;
  return Personalidad.parse(JSON.parse(fila.personalidad_json));
}

export function a2aRoutes(deps: Deps): Hono {
  const app = new Hono();
  const tareas = new InMemoryTaskStore();

  app.get('/:id/.well-known/agent-card.json', (c) => {
    const id = c.req.param('id');
    const personalidad = leerPersonalidad(deps, id);
    if (!personalidad) return c.json({ error: 'not_found' }, 404);
    return c.json(construirCard({ id, personalidad }, deps.config.baseUrl));
  });

  app.post(
    '/:id/a2a',
    async (c, next) => {
      const auth = c.req.header('authorization') ?? '';
      const m = /^Bearer ([A-Za-z0-9_-]+)$/.exec(auth);
      if (!m || !verificarToken(deps.db, c.req.param('id'), m[1]!)) return noAutorizado(c);
      return next();
    },
    bodyLimit({
      maxSize: LIMITE_CUERPO,
      onError: (c) => c.json(errorRpc(-32600, 'Cuerpo de más de 16 KB'), 413),
    }),
    async (c) => {
      const id = c.req.param('id');
      const personalidad = leerPersonalidad(deps, id);
      if (!personalidad) return noAutorizado(c);

      let cuerpo: Record<string, unknown>;
      try {
        const v: unknown = JSON.parse(await c.req.text());
        if (!v || typeof v !== 'object' || Array.isArray(v)) return c.json(errorRpc(-32600, 'Petición JSON-RPC no válida'));
        cuerpo = v as Record<string, unknown>;
      } catch {
        return c.json(errorRpc(-32700, 'JSON no válido'));
      }

      const version = c.req.header(A2A_VERSION_HEADER) || '0.3';
      const card = construirCardSdk({ id, personalidad }, deps.config.baseUrl);
      const handler = new DefaultRequestHandler(card, tareas, ejecutorFijo);
      const idPeticion = (cuerpo.id ?? null) as string | number | null;
      // Solo la versión pedida llega al contexto del SDK: ni Authorization ni el resto de cabeceras.
      const contexto = new ServerCallContext({ user: usuarioModerador, requestedVersion: version });

      if (version === '0.3') {
        const respuesta = await new LegacyJsonRpcTransportHandler(handler).handle(cuerpo, contexto);
        if (Symbol.asyncIterator in respuesta) return c.json({ ...errorRpc(-32004, 'Streaming no soportado'), id: idPeticion });
        return c.json(respuesta);
      }
      try {
        validateVersion(version, card, 'JSONRPC');
      } catch (e) {
        return c.json({ jsonrpc: '2.0', id: idPeticion, error: JsonRpcTransportHandler.mapToJSONRPCError(e) });
      }
      const respuesta = await new JsonRpcTransportHandler(handler).handle(cuerpo, contexto);
      if (Symbol.asyncIterator in respuesta) return c.json({ ...errorRpc(-32004, 'Streaming no soportado'), id: idPeticion });
      return c.json(respuesta);
    },
  );

  app.all('*', (c) => c.json({ error: 'not_found' }, 404));
  return app;
}
