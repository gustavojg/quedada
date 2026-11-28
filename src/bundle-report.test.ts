import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatReport, moduleName, routeReport, sourceBytes, type ChunkReport } from '../scripts/bundle-report.js';

const NM = 'turbopack:///[project]/node_modules/.pnpm/x@1/node_modules';

/**
 * web/ de mentira con la portada, dos chunks JS con su .map y un CSS sin .map. En los mapas, "AAAA,KCAA"
 * asigna las 5 primeras columnas de la línea al source 0 y el resto al source 1.
 */
function fakeWeb() {
  const web = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-report-'));
  const chunks = path.join(web, 'out', '_next', 'static', 'chunks');
  fs.mkdirSync(chunks, { recursive: true });
  const big = `${'a'.repeat(5)}${'b'.repeat(95)}`;
  fs.writeFileSync(path.join(chunks, 'big.js'), `${big}\n//# sourceMappingURL=big-map.js.map`);
  fs.writeFileSync(
    path.join(chunks, 'big-map.js.map'),
    JSON.stringify({
      version: 3,
      sources: [`${NM}/next/dist/client/app-index.js`, `${NM}/next/dist/compiled/react-dom/cjs/react-dom-client.production.js`],
      mappings: 'AAAA,KCAA',
    }),
  );
  fs.writeFileSync(path.join(chunks, 'small.js'), `${'c'.repeat(20)}\n//# sourceMappingURL=small.js.map`);
  fs.writeFileSync(
    path.join(chunks, 'small.js.map'),
    JSON.stringify({ version: 3, sources: ['turbopack:///[project]/web/src/ui/Nav.tsx'], mappings: 'AAAA' }),
  );
  fs.writeFileSync(path.join(chunks, 'nomap.css'), 'x'.repeat(40));
  fs.writeFileSync(
    path.join(web, 'out', 'index.html'),
    '<html><head><link rel="stylesheet" href="/_next/static/chunks/nomap.css"/>' +
      '<script src="/_next/static/chunks/small.js" async=""></script><script src="/_next/static/chunks/big.js" async=""></script></head></html>',
  );
  return web;
}

describe('moduleName', () => {
  it('agrupa por paquete y primera carpeta útil; el código propio por su ruta', () => {
    expect(moduleName(`${NM}/next/dist/compiled/react-dom/cjs/react-dom-client.production.js`)).toBe('next/react-dom');
    expect(moduleName(`${NM}/@astryxdesign/core/dist/AppShell/AppShell.js`)).toBe('@astryxdesign/core/AppShell');
    expect(moduleName(`${NM}/react-dom/cjs/react-dom-client.production.js`)).toBe('react-dom/react-dom-client.production');
    expect(moduleName('turbopack:///[project]/web/src/ui/Nav.tsx')).toBe('web/src/ui/Nav.tsx');
    expect(moduleName('turbopack:///[turbopack]/browser/runtime/base/runtime-base.ts')).toBe('[turbopack]/browser');
  });
});

describe('sourceBytes', () => {
  it('reparte los bytes generados entre los sources del mapa', () => {
    const bytes = sourceBytes('aaaaabbbbb', { version: 3, sources: ['s0', 's1'], mappings: 'AAAA,KCAA' });
    expect(Object.fromEntries(bytes)).toEqual({ s0: 5, s1: 5 });
  });

  it('entiende los mapas por secciones (los CSS de Turbopack)', () => {
    const map = {
      version: 3,
      sections: [
        { offset: { line: 0, column: 0 }, map: { version: 3, sources: ['a.css'], mappings: 'AAAA' } },
        { offset: { line: 1, column: 0 }, map: { version: 3, sources: ['b.css'], mappings: 'AAAA' } },
      ],
    };
    expect(Object.fromEntries(sourceBytes('aaa\nbbbbbb', map))).toEqual({ 'a.css': 3, 'b.css': 6 });
  });
});

describe('routeReport + formatReport', () => {
  it('lista cada chunk con sus bytes de mayor a menor, los módulos más pesados y «sin mapa» si falta el .map', () => {
    const report = routeReport(fakeWeb(), '/');
    expect(report.map((c) => c.file.split('/').pop())).toEqual(['big.js', 'small.js', 'nomap.css']);
    const big = report[0] as ChunkReport;
    expect(big.modules?.[0]).toEqual({ name: 'next/react-dom', bytes: 95 });
    expect(report[2]?.modules).toBeNull();

    const table = formatReport('/', report);
    const lines = table.split('\n');
    const at = (s: string) => lines.findIndex((l) => l.includes(s));
    expect(at('big.js')).toBeGreaterThan(-1);
    expect(at('big.js')).toBeLessThan(at('small.js'));
    expect(table).toMatch(/big\.js[^\n]*next\/react-dom 95 B/);
    expect(table).toMatch(/nomap\.css[^\n]*sin mapa/);
    expect(table).toContain('web/src/ui/Nav.tsx');
    expect(table).toMatch(/JS total/);
    expect(table).toMatch(/CSS total/);
  });

  it('ordena por bytes aunque la entrada venga desordenada y se limita a 5 módulos', () => {
    const mods = Array.from({ length: 7 }, (_, i) => ({ name: `m${i}`, bytes: i + 1 }));
    const chunks: ChunkReport[] = [
      { file: '/_next/static/chunks/a.js', kind: 'js', bytes: 10, brBytes: null, modules: mods },
      { file: '/_next/static/chunks/b.js', kind: 'js', bytes: 2048, brBytes: 900, modules: [] },
    ];
    const table = formatReport('/', chunks);
    expect(table.indexOf('b.js')).toBeLessThan(table.indexOf('a.js'));
    expect(table).toContain('m6');
    expect(table).not.toMatch(/\bm1\b/);
    expect(table).toContain('2.0 KB');
  });

  it('una ruta inexistente da error claro', () => {
    expect(() => routeReport(fakeWeb(), '/no-existe/')).toThrow(/no-existe/);
  });
});
