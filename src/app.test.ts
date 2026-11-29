import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { testApp } from './testing.js';

/** web/out de mentira: el de verdad lo prueba `pnpm test:build` (tests/build/). */
function fakeWeb() {
  const { app, webDir } = testApp();
  fs.writeFileSync(path.join(webDir, 'index.html'), '<html><body>portada</body></html>');
  fs.writeFileSync(path.join(webDir, '404.html'), '<html><body>no encontrada</body></html>');
  fs.mkdirSync(path.join(webDir, 'contacto'));
  fs.writeFileSync(path.join(webDir, 'contacto', 'index.html'), '<html><body>contacto</body></html>');
  fs.mkdirSync(path.join(webDir, '_next', 'static'), { recursive: true });
  fs.writeFileSync(path.join(webDir, '_next', 'static', 'a1b2.js'), 'console.log(1)');
  return app;
}

describe('app', () => {
  const app = fakeWeb();

  it('responde /health con el commit servido', async () => {
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, commit: 'abc1234' });
  });

  it('/health devuelve el commit inyectado', async () => {
    const { app } = testApp({ commit: 'deadbee' });
    expect(await (await app.request('/health')).json()).toMatchObject({ ok: true, commit: 'deadbee' });
  });

  it('/health devuelve commit null si no se inyecta', async () => {
    const { app } = testApp({ commit: null });
    expect(await (await app.request('/health')).json()).toMatchObject({ ok: true, commit: null });
  });

  it('sirve la portada estática en /', async () => {
    const res = await app.request('/');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toContain('portada');
  });

  it('redirige a la barra final y sirve el index.html del directorio', async () => {
    const res = await app.request('/contacto?x=1');
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe('/contacto/?x=1');
    expect(await (await app.request('/contacto/')).text()).toContain('contacto');
  });

  it('da caché immutable a /_next/static', async () => {
    const res = await app.request('/_next/static/a1b2.js');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('immutable');
    expect((await app.request('/')).headers.get('cache-control') ?? '').not.toContain('immutable');
  });

  it('responde 404 con 404.html a lo desconocido y JSON en /api', async () => {
    const res = await app.request('/no-existe');
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('no encontrada');
    const api = await app.request('/api/nada');
    expect(api.status).toBe(404);
    expect(await api.json()).toEqual({ error: 'not_found' });
  });
});

describe('catálogo al arranque', () => {
  it('arranca con el catálogo real', () => {
    expect(() => testApp()).not.toThrow();
  });

  it('un plan roto impide arrancar con fichero y campo', () => {
    const catalogoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'catalogo-'));
    fs.writeFileSync(path.join(catalogoDir, 'plan.json'), JSON.stringify({ id: 'plan', coste_pp: -1 }));
    expect(() => testApp({ catalogoDir })).toThrow(/^plan\.json: /);
    const real = JSON.parse(fs.readFileSync(path.join('content/catalogo', 'padel.json'), 'utf8'));
    fs.writeFileSync(path.join(catalogoDir, 'plan.json'), JSON.stringify({ ...real, id: 'plan', coste_pp: -1 }));
    expect(() => testApp({ catalogoDir })).toThrow(/^plan\.json: coste_pp: /);
  });

  it('un directorio inexistente impide arrancar', () => {
    const catalogoDir = path.join(os.tmpdir(), 'no-existe-catalogo-app-xyz');
    expect(() => testApp({ catalogoDir })).toThrow(`catalogo: ${catalogoDir}: no existe`);
  });
});
