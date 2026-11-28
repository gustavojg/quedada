import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkBudget, formatViolations, loadBudget, manifestFiles, routeAssets } from '../../src/perf-budget.js';
import { testApp } from '../../src/testing.js';

/**
 * `pnpm test:build`: presupuesto de bundle sobre el web/out real (tras `pnpm build`). Bloquea porque es
 * determinista sobre artefactos del build; Lighthouse y las mediciones en ejecución no bloquean nunca.
 * Para ajustarlo por producto: perf-budget.json en la raíz (ver README, «Presupuesto de bundle»).
 */
const webDir = path.resolve('web');
const budget = loadBudget(path.resolve('perf-budget.json'));

describe('presupuesto de bundle (perf-budget.json)', () => {
  if (!fs.existsSync(path.join(webDir, 'out', 'index.html'))) throw new Error('falta web/out: ejecuta `pnpm build` antes');
  const assets = routeAssets(webDir);

  it('encuentra la portada con su JS y su CSS de /_next/static', () => {
    const home = assets.find((a) => a.route === '/');
    expect(home, 'web/out/index.html').toBeDefined();
    expect(home?.js.length, 'la portada no carga ningún JS de /_next/static').toBeGreaterThan(0);
    expect(home?.css.length, 'la portada no enlaza ningún CSS de /_next/static').toBeGreaterThan(0);
  });

  it('el HTML exportado coincide con el build-manifest de Next (si existe)', () => {
    const manifest = manifestFiles(webDir);
    if (!manifest) return;
    const home = new Set(assets.find((a) => a.route === '/')?.js.map((a) => a.file));
    // Fuente primaria: el HTML (lo que sirve Hono). El manifest solo contrasta que no se nos escape nada.
    for (const f of manifest.rootMainFiles) expect(home.has(f), `${f} del build-manifest no está en la portada`).toBe(true);
  });

  it('perf-budget.json es válido y no deja más de un 5 % de holgura sobre la portada', () => {
    const raw = JSON.parse(fs.readFileSync(path.resolve('perf-budget.json'), 'utf8')) as Record<string, unknown>;
    // Si el fichero no fuera válido, loadBudget devolvería el presupuesto por defecto sin avisar.
    expect(budget).toEqual({ maxJsBytes: raw.maxJsBytes, maxCssBytes: raw.maxCssBytes, staticRoutes: raw.staticRoutes ?? [] });
    const home = assets.find((a) => a.route === '/');
    const js = (home?.js ?? []).reduce((n, a) => n + a.bytes, 0);
    const css = (home?.css ?? []).reduce((n, a) => n + a.bytes, 0);
    // Medido + 5 %, redondeado hacia arriba al KB (README, «Presupuesto de bundle»).
    const ceil = (n: number) => Math.ceil((n * 1.05) / 1024) * 1024;
    expect(budget.maxJsBytes, `maxJsBytes: la portada carga ${js} B de JS`).toBeLessThanOrEqual(ceil(js));
    expect(budget.maxCssBytes, `maxCssBytes: la portada carga ${css} B de CSS`).toBeLessThanOrEqual(ceil(css));
  });

  it('ninguna ruta supera el presupuesto', () => {
    const violations = checkBudget(assets, budget);
    expect(violations, `presupuesto superado:\n${formatViolations(violations, assets)}`).toEqual([]);
  });
});

describe('build ligero (web/next.config.ts, layout.tsx)', () => {
  const html = fs.readFileSync(path.join(webDir, 'out', 'index.html'), 'utf8');

  it('la portada precarga la WOFF2 latina de Figtree', () => {
    const preload = html.match(/<link[^>]*rel="preload"[^>]*as="font"[^>]*>/g) ?? [];
    expect(preload.some((l) => /figtree_latin_wght_normal[^"]*\.woff2/.test(l) && /crossorigin/i.test(l)), preload.join('\n')).toBe(true);
    expect(html).not.toMatch(/latin[-_]ext[^"]*\.woff2/);
  });

  it('cada chunk JS de la portada tiene su source map', () => {
    for (const a of routeAssets(webDir).find((r) => r.route === '/')?.js ?? []) {
      const code = fs.readFileSync(path.join(webDir, 'out', a.file), 'utf8');
      const map = /sourceMappingURL=(\S+)/.exec(code)?.[1];
      expect(map && fs.existsSync(path.join(webDir, 'out', path.dirname(a.file), decodeURIComponent(map))), `${a.file} sin .map`).toBe(true);
    }
  });

  it('los chunks de la portada son de producción', () => {
    // Un React de desarrollo en el bundle (NODE_ENV mal fijado) o dos copias de react-dom-client lo multiplican.
    const copies: string[] = [];
    for (const a of routeAssets(webDir).find((r) => r.route === '/')?.js ?? []) {
      const abs = path.join(webDir, 'out', a.file);
      const code = fs.readFileSync(abs, 'utf8');
      for (const mark of ['react-dom-client.development', 'Download the React DevTools', 'react.development', 'scheduler.development']) {
        expect(code.includes(mark), `${a.file} trae «${mark}»: build de desarrollo`).toBe(false);
      }
      const url = /sourceMappingURL=(\S+)/.exec(code)?.[1];
      if (!url) continue;
      const { sources = [] } = JSON.parse(fs.readFileSync(path.join(path.dirname(abs), decodeURIComponent(url)), 'utf8')) as { sources?: string[] };
      expect(sources.filter((s) => /\.development\.js$/.test(s)), `${a.file}: módulos de desarrollo`).toEqual([]);
      copies.push(...sources.filter((s) => /react-dom-client\.[a-z]+\.js$/.test(s)).map((s) => `${a.file}: ${s}`));
    }
    expect(copies, 'copias de react-dom-client en la portada').toHaveLength(1);
  });
});

describe('precompresión del build (scripts/precompress.ts)', () => {
  const { app } = testApp({ webDir: path.join(webDir, 'out') });

  it('cada JS y CSS de la portada tiene su .br y su .gz', () => {
    const home = routeAssets(webDir).find((a) => a.route === '/');
    for (const a of [...(home?.js ?? []), ...(home?.css ?? [])].filter((x) => x.bytes >= 1024)) {
      for (const ext of ['.br', '.gz']) expect(fs.existsSync(path.join(webDir, 'out', a.file + ext)), a.file + ext).toBe(true);
    }
  });

  it('la portada se sirve en br con las cabeceras de seguridad', async () => {
    const res = await app.request('/', { headers: { 'Accept-Encoding': 'br' } });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-encoding')).toBe('br');
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(res.headers.get('x-frame-options')).toBe('DENY');
  });
});
