import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { testApp } from './testing.js';

/** webDir temporal con los shells exportados por Next y alguna ruta estática que no se debe pisar. */
function conShells(destinos = ['mesa', 'aprobar', 'agentes/editar']) {
  const t = testApp();
  const escribir = (rel: string, html: string) => {
    fs.mkdirSync(path.dirname(path.join(t.webDir, rel)), { recursive: true });
    fs.writeFileSync(path.join(t.webDir, rel), html);
  };
  for (const d of destinos) escribir(`${d}/index.html`, `<html><body>shell ${d}</body></html>`);
  escribir('agentes/nuevo/index.html', '<html><body>crear agente</body></html>');
  escribir('agentes/index.html', '<html><body>mis agentes</body></html>');
  escribir('404.html', '<html><body>no encontrado</body></html>');
  return t;
}

describe('mountShells: ids dinámicos sobre el export estático', () => {
  it.each([
    ['/mesa/abc', 'shell mesa'],
    ['/mesa/abc/', 'shell mesa'],
    ['/historial/abc', 'shell mesa'],
    ['/historial/abc/', 'shell mesa'],
    ['/aprobar/abc', 'shell aprobar'],
    ['/agentes/abc', 'shell agentes/editar'],
  ])('%s → 200 con el HTML del destino', async (ruta, texto) => {
    const { app } = conShells();
    const res = await app.request(ruta);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/text\/html/);
    expect(await res.text()).toContain(texto);
  });

  it('HEAD también responde 200', async () => {
    const { app } = conShells();
    const res = await app.request('/mesa/abc/', { method: 'HEAD' });
    expect(res.status).toBe(200);
  });

  it('/mesa/ sigue sirviendo su index.html', async () => {
    const { app } = conShells();
    const res = await app.request('/mesa/');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('shell mesa');
  });

  it('no pisa rutas que existen en el export: /agentes/nuevo/ y /agentes/', async () => {
    const { app } = conShells();
    expect(await (await app.request('/agentes/nuevo/')).text()).toContain('crear agente');
    expect(await (await app.request('/agentes/')).text()).toContain('mis agentes');
    // Sin barra, /agentes/nuevo es un directorio del export: redirige a su index como antes.
    const r = await app.request('/agentes/nuevo');
    expect(r.status).toBe(308);
    expect(r.headers.get('location')).toBe('/agentes/nuevo/');
  });

  it.each(['/mesa/..', '/mesa/%2E%2E', '/mesa/a..b', '/mesa/abc/def', '/mesa/abc/def/'])('%s → 404', async (ruta) => {
    const { app } = conShells();
    const res = await app.request(ruta);
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain('shell');
  });

  it('si no existe el index.html de destino, 404', async () => {
    const { app } = conShells(['mesa']);
    expect((await app.request('/aprobar/abc')).status).toBe(404);
    expect((await app.request('/agentes/abc')).status).toBe(404);
  });

  it('no interfiere con la API', async () => {
    const { app } = conShells();
    expect((await app.request('/api/quedadas/abc')).status).toBe(404);
    expect((await app.request('/api/quedadas/abc')).headers.get('content-type')).toMatch(/json/);
  });
});
