import fs from 'node:fs';
import path from 'node:path';
import { serveStatic } from '@hono/node-server/serve-static';
import type { Hono } from 'hono';

/**
 * Sirve la exportación estática de Next (WEB_DIR, por defecto web/out). Se monta DESPUÉS de /health y /api.
 * - trailingSlash: /ruta → 308 a /ruta/ si existe web/out/ruta/index.html; /ruta/ sirve ese index.html.
 * - /_next/static/* lleva hash en el nombre: caché de un año, immutable.
 * - Precomprimido: `pnpm build` deja <f>.br y <f>.gz junto a cada fichero de texto (scripts/precompress.ts).
 * - Source maps: con NODE_ENV=production, /_next/static/**\/*.map responde 404; siguen en disco (el build los
 *   genera) para quien tenga acceso al servidor. En development y test se sirven.
 * - Lo que no exista responde 404 con web/out/404.html (la página not-found de Next).
 * Las cabeceras de seguridad las pone src/security-headers.ts, registrado en createApp.
 */
const COMPRESSIBLE = /^(text\/|application\/(javascript|json|xml|manifest\+json)|image\/svg\+xml)/i;

export function mountWeb(app: Hono, webDir: string): void {
  const isDir = (p: string) => !p.includes('..') && fs.statSync(path.join(webDir, p), { throwIfNoEntry: false })?.isDirectory();

  // NODE_ENV se lee en cada petición (no al importar) para que los tests puedan cambiarlo.
  app.use('/_next/static/*', async (c, next) => {
    const read = c.req.method === 'GET' || c.req.method === 'HEAD';
    if (process.env.NODE_ENV === 'production' && read && c.req.path.endsWith('.map')) return c.notFound();
    return next();
  });

  app.use('/_next/static/*', async (c, next) => {
    await next();
    if (c.res.status === 200) c.header('Cache-Control', 'public, max-age=31536000, immutable');
  });

  app.use('*', async (c, next) => {
    const p = c.req.path;
    if ((c.req.method === 'GET' || c.req.method === 'HEAD') && !p.endsWith('/') && isDir(p)) {
      const query = new URL(c.req.url).search;
      return c.redirect(`${p}/${query}`, 308);
    }
    return next();
  });

  // Vary también en la respuesta sin comprimir: si no, una caché intermedia podría servirla a quien pide br.
  app.use('*', async (c, next) => {
    await next();
    const vary = c.res.headers.get('Vary') ?? '';
    if (c.res.status === 200 && COMPRESSIBLE.test(c.res.headers.get('Content-Type') ?? '') && !/accept-encoding/i.test(vary)) {
      c.res.headers.append('Vary', 'Accept-Encoding');
    }
  });

  // precompressed: sirve <f>.br / <f>.gz (de scripts/precompress.ts) según Accept-Encoding, con
  // Content-Encoding, Vary y el Content-Type del original; sin precomprimido, el original.
  app.use('*', serveStatic({ root: webDir, precompressed: true }));

  app.notFound((c) => {
    const file = path.join(webDir, '404.html');
    if (fs.existsSync(file)) return c.html(fs.readFileSync(file, 'utf8'), 404);
    return c.text('No encontrado', 404);
  });
}
