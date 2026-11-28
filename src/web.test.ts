import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { precompress } from '../scripts/precompress.js';
import { testApp } from './testing.js';

const JS = `export const saludo = ${JSON.stringify('hola '.repeat(400))};\n`;

/** WEB_DIR temporal con portada y un .js con su .br y su .gz al lado (como los deja `pnpm build`). */
function webWithPrecompressed(over: Parameters<typeof testApp>[0] = {}) {
  const t = testApp(over);
  const dir = path.join(t.webDir, '_next', 'static', 'chunks');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(t.webDir, 'index.html'), '<html><body>portada</body></html>');
  fs.writeFileSync(path.join(dir, 'app.js'), JS);
  fs.writeFileSync(path.join(dir, 'app.js.br'), zlib.brotliCompressSync(JS));
  fs.writeFileSync(path.join(dir, 'app.js.gz'), zlib.gzipSync(JS));
  return t;
}

const get = (app: ReturnType<typeof testApp>['app'], url: string, headers: Record<string, string> = {}) =>
  app.request(url, { headers });

describe('web precomprimida', () => {
  const { app } = webWithPrecompressed();
  const url = '/_next/static/chunks/app.js';

  it('(a) Accept-Encoding: br sirve el .br con el Content-Type del original y Vary', async () => {
    const res = await get(app, url, { 'Accept-Encoding': 'gzip, deflate, br' });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-encoding')).toBe('br');
    expect(res.headers.get('content-type')).toMatch(/^(text|application)\/javascript/);
    expect(res.headers.get('vary')).toContain('Accept-Encoding');
    expect(zlib.brotliDecompressSync(Buffer.from(await res.arrayBuffer())).toString()).toBe(JS);
  });

  it('(b) solo gzip sirve el .gz', async () => {
    const res = await get(app, url, { 'Accept-Encoding': 'gzip' });
    expect(res.headers.get('content-encoding')).toBe('gzip');
    expect(res.headers.get('vary')).toContain('Accept-Encoding');
    expect(zlib.gunzipSync(Buffer.from(await res.arrayBuffer())).toString()).toBe(JS);
  });

  it('(c) sin Accept-Encoding sirve el original, con Vary para que las cachés no mezclen versiones', async () => {
    const res = await get(app, url);
    expect(res.headers.get('content-encoding')).toBeNull();
    expect(res.headers.get('vary')).toContain('Accept-Encoding');
    expect(await res.text()).toBe(JS);
  });

  it('un fichero sin precomprimido se sirve tal cual', async () => {
    const res = await get(app, '/', { 'Accept-Encoding': 'br' });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-encoding')).toBeNull();
    expect(await res.text()).toContain('portada');
  });

  it('(d) /_next/static mantiene la caché immutable también con br', async () => {
    const res = await get(app, url, { 'Accept-Encoding': 'br' });
    expect(res.headers.get('cache-control')).toContain('immutable');
  });
});

describe('cabeceras de seguridad', () => {
  const { app } = webWithPrecompressed();

  it.each(['/', '/health', '/api/x', '/no-existe'])('(e) %s lleva CSP, X-Frame-Options, Referrer-Policy, COOP y nosniff', async (url) => {
    const res = await get(app, url);
    const csp = res.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("img-src 'self' data:");
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('cross-origin-opener-policy')).toBe('same-origin');
  });

  it('(f) sin HSTS en http; con HSTS si la petición llega por https (x-forwarded-proto)', async () => {
    expect((await get(app, '/')).headers.get('strict-transport-security')).toBeNull();
    const https = await get(app, '/', { 'x-forwarded-proto': 'https' });
    expect(https.headers.get('strict-transport-security')).toMatch(/max-age=\d+/);
  });

  it('(f) con BASE_URL https, HSTS siempre', async () => {
    const webDir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-'));
    const { app } = webWithPrecompressed({ webDir, config: { webDir, baseUrl: 'https://ejemplo.es' } });
    expect((await get(app, '/health')).headers.get('strict-transport-security')).toMatch(/max-age=\d+/);
  });
});

describe('source maps', () => {
  const MAP = '{"version":3,"sources":["secreto.ts"],"mappings":"AAAA"}';
  const { app, webDir } = webWithPrecompressed();
  fs.writeFileSync(path.join(webDir, '_next', 'static', 'chunks', 'app.js.map'), MAP);
  const url = '/_next/static/chunks/app.js.map';

  afterEach(() => vi.unstubAllEnvs());

  it('(1) en producción GET de un .map responde 404 sin el contenido del mapa', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const res = await get(app, url);
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain('secreto.ts');
  });

  it('(2) en development el .map se sirve', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const res = await get(app, url);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(MAP);
  });

  it('(3) en producción el .js sigue sirviéndose', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const res = await get(app, '/_next/static/chunks/app.js');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(JS);
  });
});

describe('precompress', () => {
  it('crea .br y .gz que descomprimen al original y omite pequeños, .map e imágenes', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pre-'));
    const big = 'body { color: red }\n'.repeat(200);
    fs.mkdirSync(path.join(dir, 'a'));
    fs.writeFileSync(path.join(dir, 'a', 'app.css'), big);
    fs.writeFileSync(path.join(dir, 'index.html'), `<html>${big}</html>`);
    fs.writeFileSync(path.join(dir, 'tiny.js'), 'var a=1;');
    fs.writeFileSync(path.join(dir, 'app.js.map'), big);
    fs.writeFileSync(path.join(dir, 'foto.png'), big);
    fs.writeFileSync(path.join(dir, 'fuente.woff2'), big);

    const written = precompress(dir);

    expect(zlib.brotliDecompressSync(fs.readFileSync(path.join(dir, 'a', 'app.css.br'))).toString()).toBe(big);
    expect(zlib.gunzipSync(fs.readFileSync(path.join(dir, 'a', 'app.css.gz'))).toString()).toBe(big);
    expect(fs.existsSync(path.join(dir, 'index.html.br'))).toBe(true);
    for (const f of ['tiny.js', 'app.js.map', 'foto.png', 'fuente.woff2']) {
      expect(fs.existsSync(path.join(dir, `${f}.br`)), f).toBe(false);
      expect(fs.existsSync(path.join(dir, `${f}.gz`)), f).toBe(false);
    }
    expect(written.length).toBe(4);
    // Idempotente: una segunda pasada no comprime los .br/.gz ya escritos.
    precompress(dir);
    expect(fs.existsSync(path.join(dir, 'a', 'app.css.br.br'))).toBe(false);
  });
});
