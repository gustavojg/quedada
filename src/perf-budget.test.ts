import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkBudget, DEFAULT_BUDGET, formatViolations, loadBudget, routeAssets, type Budget } from './perf-budget.js';

const KB = 1024;

/** web/ de mentira: out/<ruta>/index.html que enlaza ficheros de /_next/static con el tamaño pedido. */
function fakeWeb(routes: Record<string, { js?: Record<string, number | string>; css?: Record<string, number> }>) {
  const web = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-'));
  const chunks = path.join(web, 'out', '_next', 'static', 'chunks');
  fs.mkdirSync(chunks, { recursive: true });
  const write = (name: string, body: number | string) =>
    fs.writeFileSync(path.join(chunks, name), typeof body === 'number' ? 'x'.repeat(body) : body);
  for (const [route, { js = {}, css = {} }] of Object.entries(routes)) {
    const tags = [
      ...Object.keys(css).map((f) => `<link rel="stylesheet" href="/_next/static/chunks/${f}" data-precedence="next"/>`),
      ...Object.keys(js).map((f) => `<script src="/_next/static/chunks/${f}" async=""></script>`),
    ];
    for (const [f, body] of [...Object.entries(js), ...Object.entries(css)]) write(f, body);
    const dir = path.join(web, 'out', route);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), `<html><head>${tags.join('')}</head><body></body></html>`);
  }
  return { web, chunks };
}

const budget = (over: Partial<Budget> = {}): Budget => ({ ...DEFAULT_BUDGET, ...over });

describe('routeAssets', () => {
  it('devuelve por ruta los JS y CSS de /_next/static con su tamaño', () => {
    const { web } = fakeWeb({ '': { js: { 'a.js': 10 * KB }, css: { 'a.css': 2 * KB } }, contacto: { js: { 'b.js': KB } } });
    const assets = routeAssets(web);
    const home = assets.find((a) => a.route === '/');
    expect(home?.js).toEqual([expect.objectContaining({ file: '/_next/static/chunks/a.js', bytes: 10 * KB })]);
    expect(home?.css).toEqual([expect.objectContaining({ file: '/_next/static/chunks/a.css', bytes: 2 * KB })]);
    expect(assets.find((a) => a.route === '/contacto/')?.js.map((a) => a.bytes)).toEqual([KB]);
  });

  it('no cuenta los scripts noModule (los navegadores modernos no los descargan) ni los de fuera de /_next/static', () => {
    const { web, chunks } = fakeWeb({ '': { js: { 'a.js': KB } } });
    fs.writeFileSync(path.join(chunks, 'poly.js'), 'x'.repeat(50 * KB));
    const html = path.join(web, 'out', 'index.html');
    fs.writeFileSync(
      html,
      fs.readFileSync(html, 'utf8').replace(
        '</head>',
        '<script src="/_next/static/chunks/poly.js" noModule=""></script><script src="https://cdn.example/x.js"></script></head>',
      ),
    );
    expect(routeAssets(web)[0]?.js.map((a) => a.file)).toEqual(['/_next/static/chunks/a.js']);
  });

  it('(e) ignora .br, .gz y .map: el tamaño es el del fichero sin comprimir', () => {
    const { web, chunks } = fakeWeb({ '': { js: { 'a.js': 10 * KB } } });
    for (const ext of ['.br', '.gz', '.map']) fs.writeFileSync(path.join(chunks, `a.js${ext}`), 'x'.repeat(500 * KB));
    const html = path.join(web, 'out', 'index.html');
    fs.writeFileSync(
      html,
      fs.readFileSync(html, 'utf8').replace('</head>', '<script src="/_next/static/chunks/a.js.map"></script></head>'),
    );
    const [home] = routeAssets(web);
    expect(home?.js).toEqual([expect.objectContaining({ file: '/_next/static/chunks/a.js', bytes: 10 * KB })]);
    expect(checkBudget(routeAssets(web), budget())).toEqual([]);
  });

  it('marca los chunks que contienen react-dom', () => {
    const { web } = fakeWeb({ '': { js: { 'rd.js': 'var x="react-dom";', 'b.js': 'var y=1;' } } });
    const [home] = routeAssets(web);
    expect(home?.js.find((a) => a.file.endsWith('rd.js'))?.reactDom).toBe(true);
    expect(home?.js.find((a) => a.file.endsWith('b.js'))?.reactDom).toBe(false);
  });
});

describe('checkBudget', () => {
  it('(a) 300 KB de JS y 100 KB de CSS caben en el presupuesto por defecto', () => {
    const { web } = fakeWeb({ '': { js: { 'a.js': 200 * KB, 'b.js': 100 * KB }, css: { 'a.css': 100 * KB } } });
    expect(checkBudget(routeAssets(web), budget())).toEqual([]);
  });

  it('(b) 400 KB de JS da una violación de JS', () => {
    const { web } = fakeWeb({ '': { js: { 'a.js': 250 * KB, 'b.js': 150 * KB } } });
    const v = checkBudget(routeAssets(web), budget());
    expect(v).toEqual([expect.objectContaining({ route: '/', kind: 'js', bytes: 400 * KB, limit: DEFAULT_BUDGET.maxJsBytes })]);
  });

  it('(c) 130 KB de CSS da una violación de CSS', () => {
    const { web } = fakeWeb({ '': { css: { 'a.css': 130 * KB } } });
    const v = checkBudget(routeAssets(web), budget());
    expect(v).toEqual([expect.objectContaining({ route: '/', kind: 'css', bytes: 130 * KB, limit: DEFAULT_BUDGET.maxCssBytes })]);
  });

  it('(d) una ruta de staticRoutes con un chunk de react-dom da violación; sin él, no', () => {
    const { web } = fakeWeb({
      precios: { js: { 'rd.js': 'require("react-dom")' } },
      faq: { js: { 'plain.js': 'var a=1;' } },
      app: { js: { 'rd.js': 'require("react-dom")' } },
    });
    const v = checkBudget(routeAssets(web), budget({ staticRoutes: ['/precios', '/faq/'] }));
    expect(v).toEqual([expect.objectContaining({ route: '/precios/', kind: 'react-dom', files: ['/_next/static/chunks/rd.js'] })]);
  });
});

describe('loadBudget', () => {
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'budget-'));

  it('lee perf-budget.json', () => {
    const f = path.join(tmp(), 'perf-budget.json');
    fs.writeFileSync(f, JSON.stringify({ maxJsBytes: 1, maxCssBytes: 2, staticRoutes: ['/x'] }));
    expect(loadBudget(f)).toEqual({ maxJsBytes: 1, maxCssBytes: 2, staticRoutes: ['/x'] });
  });

  it('(f) ausente o inválido usa los valores por defecto', () => {
    const dir = tmp();
    expect(loadBudget(path.join(dir, 'no-existe.json'))).toEqual(DEFAULT_BUDGET);
    const bad = path.join(dir, 'perf-budget.json');
    fs.writeFileSync(bad, '{ esto no es json');
    expect(loadBudget(bad)).toEqual(DEFAULT_BUDGET);
    fs.writeFileSync(bad, JSON.stringify({ maxJsBytes: 'mucho' }));
    expect(loadBudget(bad)).toEqual(DEFAULT_BUDGET);
  });

  it('el perf-budget.json de la plantilla es válido y más estricto que el de la entrega anterior', () => {
    const file = path.resolve('perf-budget.json');
    expect(fs.existsSync(file), 'perf-budget.json en la raíz').toBe(true);
    const real = loadBudget(file);
    // 1048576 / 348160 eran los de la entrega 03965a249f; sin bajarlos la portada podría volver a engordar.
    expect(real.maxJsBytes).toBeLessThan(1048576);
    expect(real.maxCssBytes).toBeLessThan(348160);
    expect(real.maxJsBytes % 1024).toBe(0);
    expect(real.maxCssBytes % 1024).toBe(0);
    expect(real.staticRoutes).toEqual([]);
  });

  it('los valores por defecto son 350 KB de JS y 120 KB de CSS por ruta, sin rutas estáticas', () => {
    expect(DEFAULT_BUDGET).toEqual({ maxJsBytes: 358400, maxCssBytes: 122880, staticRoutes: [] });
  });
});

describe('formatViolations', () => {
  it('lista ruta, tamaño y los chunks de más de 100 KB', () => {
    const { web } = fakeWeb({ '': { js: { 'big.js': 300 * KB, 'small.js': 90 * KB } } });
    const assets = routeAssets(web);
    const msg = formatViolations(checkBudget(assets, budget()), assets);
    expect(msg).toContain('/');
    expect(msg).toContain('390 KB');
    expect(msg).toContain('big.js (300 KB)');
    expect(msg).not.toContain('small.js');
  });
});
