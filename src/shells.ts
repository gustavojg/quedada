import fs from 'node:fs';
import path from 'node:path';
import type { Hono } from 'hono';

/**
 * Shells para ids dinámicos sobre el export estático de Next (que no sabe de `/mesa/<id>`): cada ruta con id
 * sirve el index.html de una página exportada, y la isla de esa página lee el id de `location.pathname`.
 * Se registra en createApp antes de mountWeb (y después de /api y /agents).
 *
 * Solo actúa si la ruta no existe en el export (ni fichero ni directorio con index.html: /agentes/nuevo/ sigue
 * siendo su página) y si el id es un único segmento sin `..`. Si el index.html de destino no existe, sigue al
 * siguiente manejador (que acabará en el 404 de la web).
 */
const SHELLS: Record<string, string> = {
  mesa: 'mesa/index.html',
  historial: 'mesa/index.html',
  aprobar: 'aprobar/index.html',
  agentes: 'agentes/editar/index.html',
};

const RUTA = /^\/(mesa|historial|aprobar|agentes)\/([^/]+)\/?$/;

export function mountShells(app: Hono, webDir: string): void {
  const stat = (rel: string) => fs.statSync(path.join(webDir, rel), { throwIfNoEntry: false });
  const existeEnExport = (rel: string) => {
    const s = stat(rel);
    if (!s) return false;
    return s.isFile() || (s.isDirectory() && stat(path.join(rel, 'index.html'))?.isFile() === true);
  };

  app.use('*', async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') return next();
    const m = RUTA.exec(c.req.path);
    if (!m) return next();
    const [, raiz, id] = m as unknown as [string, string, string];
    // El id llega ya decodificado por Hono; se comprueba también la forma cruda por si acaso.
    if (id.includes('..') || id.includes('\\') || decodeURIComponentSeguro(id).includes('..')) return next();
    if (existeEnExport(`${raiz}/${id}`)) return next();
    const destino = SHELLS[raiz]!;
    if (!stat(destino)?.isFile()) return next();
    return c.html(fs.readFileSync(path.join(webDir, destino), 'utf8'));
  });
}

function decodeURIComponentSeguro(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return '..';
  }
}
