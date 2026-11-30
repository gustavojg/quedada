import { Hono, type Context } from 'hono';
import type { DatabaseSync } from 'node:sqlite';
import type { Config } from './config.js';
import { a2aRoutes } from './a2a/servidor.js';
import { crearLogger, type Logger } from './log.js';
import type { Bus } from './moderador/bus.js';
import { agentesRoutes, lineasRojasRoutes, plantillasRoutes } from './routes/agentes.js';
import { aprobarRoutes } from './routes/aprobar.js';
import { quedadasRoutes } from './routes/quedadas.js';
import { cargarCatalogo, cargarPersonas, cargarVoces } from './contenido/cargar.js';
import { sembrarPersonas } from './contenido/sembrar.js';
import { securityHeaders } from './security-headers.js';
import { mountShells } from './shells.js';
import { mountWeb } from './web.js';
import { APP_NAME } from '../web/src/lib/site.js';

/** Todo lo que la app necesita del exterior, por parámetro: los tests pasan BD ':memory:' y reloj fijo. */
export interface Deps {
  db: DatabaseSync;
  now: () => Date;
  /** IP del cliente (en el servidor, getConnInfo); para límites de envío y auditoría. */
  clientIp: (c: Context) => string;
  config: Pick<Config, 'webDir' | 'baseUrl' | 'llmProvider' | 'maxRondas' | 'turnoPausaMs' | 'turnoTimeoutMs' | 'mesaAprueba'> &
    Partial<Pick<Config, 'warnings'>>;
  /** Logger de peticiones y avisos (src/log.ts); por defecto, a consola. */
  log?: Logger;
  /** Bus de eventos de la negociación (SSE); por defecto uno en memoria por app (`busDe(deps)`). */
  bus?: Bus;
  /** Commit servido, inyectado por el arranque (SF_COMMIT vía loadConfig); /health lo devuelve. */
  commit?: string | null;
  /** Directorio del catálogo; por defecto `content/catalogo`. Los tests pasan uno temporal. */
  catalogoDir?: string;
}

export function createApp(deps: Deps): Hono {
  const app = new Hono();
  const log = deps.log ?? crearLogger();
  // Los avisos de configuración (p. ej. LLM_PROVIDER no disponible) salen por el logger.
  for (const aviso of deps.config.warnings ?? []) log.warn(aviso);

  // Primero el log, para que cubra todas las peticiones (patrón de ruta, estado y ms; nada más).
  app.use('*', log.middleware);

  // Antes de las rutas, para que cubra /api, /health, la web y los 404. HSTS solo si se sirve por https.
  const https = deps.config.baseUrl.startsWith('https://');
  app.use('*', securityHeaders({ hsts: (c) => https || c.req.header('x-forwarded-proto') === 'https' }));

  app.get('/health', (c) => c.json({ ok: true, app: APP_NAME, commit: deps.commit ?? null }));

  // Rutas de la API aquí, un módulo por recurso: app.route('/api/<recurso>', <recurso>Routes(deps)).
  // El moderador habla con los agentes por HTTP contra esta misma app (A2A en proceso, ADR 0002).
  app.route('/api/quedadas', quedadasRoutes(deps, (req) => app.fetch(req)));
  app.route('/api/agentes', agentesRoutes(deps));
  app.route('/api/plantillas', plantillasRoutes(deps));
  app.route('/api/lineas-rojas', lineasRojasRoutes(deps));
  // Enlaces de aprobación con token (ADR 0004).
  app.route('/api/aprobar', aprobarRoutes(deps, (req) => app.fetch(req)));
  app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404));

  // Catálogo: un plan roto lanza «<fichero>: <campo>: <motivo>» y la app no arranca.
  cargarCatalogo(deps.catalogoDir);
  // Personas de ejemplo: un fichero roto lanza «<fichero>: <campo>: <motivo>» y la app no arranca.
  sembrarPersonas(deps.db, cargarPersonas(), deps.now());
  // Voces de `scripted`: una plantilla rota lanza «scripted.json: <campo>: <motivo>» y la app no arranca.
  cargarVoces();
  // Agentes A2A locales (ADR 0002); su propio 404 JSON evita que /agents/* caiga en la web estática.
  app.route('/agents', a2aRoutes(deps));

  // Ids dinámicos (/mesa/<id>, /historial/<id>, /aprobar/<id>, /agentes/<id>) sobre los shells del export.
  mountShells(app, deps.config.webDir);
  // El frontend estático va el último: captura todo lo que no sea /health ni /api.
  mountWeb(app, deps.config.webDir);
  return app;
}
