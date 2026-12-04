import { randomUUID, timingSafeEqual } from 'node:crypto';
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
import { decidirTurno } from '../agentes/cerebro.js';
import { crearProveedor, type Proveedor } from '../agentes/proveedores/index.js';
import { cargarCatalogo, cargarVoces } from '../contenido/cargar.js';
import { crearLogger } from '../log.js';
import { Personalidad, Preferencias, type Persona, type Plan } from '../contenido/esquemas.js';
import { mulberry32 } from '../motor/prng.js';
import { construirCard, construirCardSdk } from './card.js';
import { leerTurno, LIMITE_CUERPO, Respuesta } from './mensajes.js';
import { obtenerSecreto, tokenAgente, verificarToken } from './tokens.js';

/**
 * Agentes A2A locales bajo `/agents/:id/` (ADR 0002, docs/spike-a2a.md).
 * Se usa el núcleo del SDK oficial (`DefaultRequestHandler` + `JsonRpcTransportHandler`, sin Express) y Hono
 * solo hace de transporte: autenticación Bearer, límite de 16 KB y parseo del cuerpo.
 * Versión del protocolo como en el adaptador Express del SDK: `A2A-Version` ausente o «0.3» → v0.3
 * (`message/send`); «1.0» → v1.0 (`SendMessage`). Nunca se registran cabeceras, cuerpos ni tokens.
 */

export { LIMITE_CUERPO };

const usuarioModerador: User = { isAuthenticated: true, userName: 'moderador' };

/** Lo que el ejecutor deja al handler: si falló, el handler sustituye la respuesta del SDK por un error. */
type Estado = { fallo: null | 'turno' | 'interno' };

/**
 * Ejecutor de una petición: lee el Turno (JSON en la primera parte de texto), decide con el cerebro y publica
 * la Respuesta validada como un único mensaje de texto. Nunca lanza (el SDK registraría el error con el
 * contenido): un fallo se anota en `estado` y el handler responde el error JSON-RPC sin eco del contenido.
 */
function crearEjecutor(persona: Persona, catalogo: Plan[], proveedor: Proveedor, estado: Estado): AgentExecutor {
  return {
    async execute(ctx, bus) {
      let texto = '';
      try {
        const parte = ctx.userMessage.parts[0]?.content;
        const leido = parte?.$case === 'text' ? leerTurno(parte.value) : null;
        if (!leido?.ok) estado.fallo = 'turno';
        else {
          const { turno } = leido;
          const prng = mulberry32(turno.semilla + turno.ronda);
          const r = Respuesta.safeParse(decidirTurno({ turno, persona, catalogo, proveedor, prng }));
          if (r.success) texto = JSON.stringify(r.data);
          else estado.fallo = 'interno';
        }
      } catch {
        estado.fallo = 'interno';
      }
      const respuesta: Message = {
        messageId: randomUUID(),
        contextId: ctx.contextId,
        taskId: '',
        role: Role.ROLE_AGENT,
        parts: [{ content: { $case: 'text', value: texto }, metadata: undefined, filename: '', mediaType: 'application/json' }],
        metadata: undefined,
        extensions: [],
        referenceTaskIds: [],
      };
      bus.publish({ kind: 'message', data: respuesta });
      bus.finished();
    },
    async cancelTask() {},
  };
}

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

/**
 * Persona del agente como Persona; null si no existe, lanza si está corrupta. Con `quedadaId` es la copia
 * congelada de `participante` (null si ese agente no participa en la quedada); sin él, la fila viva de `agente`.
 */
function leerPersona(deps: Deps, id: string, quedadaId?: string): Persona | null {
  if (quedadaId !== undefined) {
    const f = deps.db.prepare('SELECT persona_json FROM participante WHERE quedada_id = ? AND agente_id = ?').get(quedadaId, id) as
      | { persona_json: string }
      | undefined;
    if (!f) return null;
    const p = JSON.parse(f.persona_json) as { personalidad?: unknown; preferencias?: unknown };
    return { id, personalidad: Personalidad.parse(p.personalidad), preferencias: Preferencias.parse(p.preferencias) };
  }
  const fila = deps.db.prepare('SELECT personalidad_json, preferencias_json FROM agente WHERE id = ?').get(id) as
    | { personalidad_json: string; preferencias_json: string }
    | undefined;
  if (!fila) return null;
  return {
    id,
    personalidad: Personalidad.parse(JSON.parse(fila.personalidad_json)),
    preferencias: Preferencias.parse(JSON.parse(fila.preferencias_json)),
  };
}

/** `quedada_id` de la primera parte de texto del mensaje, sin validar del todo (`leerTurno` lo hace después). */
function extraerQuedadaId(cuerpo: Record<string, unknown>): string | undefined {
  try {
    const params = cuerpo.params as { message?: { parts?: { text?: unknown }[] } } | undefined;
    const texto = params?.message?.parts?.[0]?.text;
    if (typeof texto !== 'string') return undefined;
    const q = (JSON.parse(texto) as { quedada_id?: unknown } | null)?.quedada_id;
    return typeof q === 'string' ? q : undefined;
  } catch {
    return undefined;
  }
}

/** Agente borrado a mitad de negociación: solo vale el token de versión 1 (la que firma el moderador). */
function tokenDeAgenteBorrado(deps: Deps, id: string, presentado: string): boolean {
  if (deps.db.prepare('SELECT 1 FROM agente WHERE id = ?').get(id)) return false;
  const esperado = Buffer.from(tokenAgente(obtenerSecreto(deps.db), id, 1));
  const dado = Buffer.from(presentado);
  return dado.length === esperado.length && timingSafeEqual(dado, esperado);
}

export function a2aRoutes(deps: Deps): Hono {
  const app = new Hono();
  const tareas = new InMemoryTaskStore();
  // Una sola vez por app: un catálogo o unas voces rotas impiden arrancar.
  const catalogo = cargarCatalogo(deps.catalogoDir);
  // El aviso de LLM_PROVIDER va por el logger (src/log.ts), no por console.warn.
  const log = deps.log ?? crearLogger();
  const proveedor = crearProveedor(deps.config.llmProvider, (m) => log.warn(m), cargarVoces());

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
      const aid = c.req.param('id');
      if (!m || !(verificarToken(deps.db, aid, m[1]!) || tokenDeAgenteBorrado(deps, aid, m[1]!))) return noAutorizado(c);
      return next();
    },
    bodyLimit({
      maxSize: LIMITE_CUERPO,
      onError: (c) => c.json(errorRpc(-32600, 'Cuerpo de más de 16 KB'), 413),
    }),
    async (c) => {
      const id = c.req.param('id');
      let cuerpo: Record<string, unknown>;
      try {
        const v: unknown = JSON.parse(await c.req.text());
        if (!v || typeof v !== 'object' || Array.isArray(v)) return c.json(errorRpc(-32600, 'Petición JSON-RPC no válida'));
        cuerpo = v as Record<string, unknown>;
      } catch {
        return c.json(errorRpc(-32700, 'JSON no válido'));
      }

      const persona = leerPersona(deps, id, extraerQuedadaId(cuerpo));
      if (!persona) return noAutorizado(c);
      const { personalidad } = persona;

      const version = c.req.header(A2A_VERSION_HEADER) || '0.3';
      const card = construirCardSdk({ id, personalidad }, deps.config.baseUrl);
      const estado: Estado = { fallo: null };
      const handler = new DefaultRequestHandler(card, tareas, crearEjecutor(persona, catalogo, proveedor, estado));
      const idPeticion = (cuerpo.id ?? null) as string | number | null;
      // Solo la versión pedida llega al contexto del SDK: ni Authorization ni el resto de cabeceras.
      const contexto = new ServerCallContext({ user: usuarioModerador, requestedVersion: version });
      // Si el ejecutor falló, la respuesta del SDK se descarta: error JSON-RPC sin eco del contenido.
      const responder = (respuesta: unknown) => {
        if (estado.fallo === 'turno') return c.json({ jsonrpc: '2.0', id: idPeticion, error: { code: -32602, message: 'Turno no válido' } });
        if (estado.fallo === 'interno') return c.json({ jsonrpc: '2.0', id: idPeticion, error: { code: -32603, message: 'Error interno' } });
        return c.json(respuesta);
      };

      if (version === '0.3') {
        const respuesta = await new LegacyJsonRpcTransportHandler(handler).handle(cuerpo, contexto);
        if (Symbol.asyncIterator in respuesta) return c.json({ ...errorRpc(-32004, 'Streaming no soportado'), id: idPeticion });
        return responder(respuesta);
      }
      try {
        validateVersion(version, card, 'JSONRPC');
      } catch (e) {
        return c.json({ jsonrpc: '2.0', id: idPeticion, error: JsonRpcTransportHandler.mapToJSONRPCError(e) });
      }
      const respuesta = await new JsonRpcTransportHandler(handler).handle(cuerpo, contexto);
      if (Symbol.asyncIterator in respuesta) return c.json({ ...errorRpc(-32004, 'Streaming no soportado'), id: idPeticion });
      return responder(respuesta);
    },
  );

  app.all('*', (c) => c.json({ error: 'not_found' }, 404));
  return app;
}
