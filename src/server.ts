import fs from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { createApp, type Deps } from './app.js';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { crearLogger } from './log.js';
import { crearBus } from './moderador/bus.js';
import { reanudarNegociaciones } from './routes/quedadas.js';

const config = loadConfig();
const log = crearLogger();
if (!fs.existsSync(path.join(config.webDir, 'index.html'))) {
  log.warn(`no hay ${config.webDir}/index.html; ejecuta \`pnpm build\` (solo responde /health y /api)`);
}
// Los avisos de config (config.warnings) los escribe createApp por el logger.
const deps: Deps = {
  db: openDb(path.join(config.dataDir, 'app.db')),
  now: () => new Date(),
  clientIp: (c) => getConnInfo(c).remote.address ?? 'desconocida',
  config,
  commit: config.commit,
  log,
  bus: crearBus(),
};
const app = createApp(deps);
// Quedadas que se quedaron en `negociando` por un reinicio: se reanudan sin duplicar eventos (ADR 0005).
void reanudarNegociaciones(deps, (r) => app.fetch(r));
serve({ fetch: app.fetch, port: config.port, hostname: config.host }, () => log.info(`listo en http://${config.host}:${config.port}`));
