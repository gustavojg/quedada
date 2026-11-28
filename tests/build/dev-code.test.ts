import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { mapSources } from './source-maps.js';

/**
 * `pnpm test:build`: ningún chunk de producción (todos los .js de web/out/_next/static, no solo los de la
 * portada) trae código de desarrollo de Next: devtools, React Refresh, HMR u overlay de errores. Es la guarda
 * del caso duchas4 (código de desarrollo en un build de producción). Lo complementa «los chunks de la portada
 * son de producción» de perf-budget.test.ts, que mira las marcas de React en la portada.
 *
 * Se mira el código del chunk y los `sources` de su .map (rutas de módulo), nunca `sourcesContent`: ahí está
 * el fuente original de Next, con `require('../next-devtools/...')` dentro de ramas
 * `process.env.NODE_ENV !== 'production'` que el build elimina (evidencia de ADR 0020, 2026-11-19).
 * «hmrRefresh», `NEXT_HMR_REFRESH_HEADER` y «from an HMR update» sí están en el runtime de producción y no
 * coinciden con ningún marcador.
 */
const DEV_MARKERS: readonly { name: string; re: RegExp }[] = [
  { name: 'next-devtools', re: /next-devtools/ },
  { name: 'react-refresh', re: /react-refresh/ },
  { name: '__NEXT_HMR', re: /__NEXT_HMR/ },
  { name: 'hot-reloader', re: /hot-reloader/ },
  { name: 'dev overlay', re: /dev[ -]overlay/i },
];

/** Marcadores de desarrollo presentes en un chunk: en su código o en las rutas de módulo de su .map. */
function devMarkers(code: string, sources: readonly string[] = []): string[] {
  return DEV_MARKERS.filter(({ re }) => re.test(code) || sources.some((s) => re.test(s))).map((m) => m.name);
}

const staticDir = path.resolve('web', 'out', '_next', 'static');

function jsChunks(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) return jsChunks(abs);
    // Solo el JS que se sirve: fuera .map, .br y .gz (terminan en .js.map, .js.br, .js.gz).
    return e.name.endsWith('.js') ? [abs] : [];
  });
}

describe('devMarkers (función pura)', () => {
  it('no marca código de producción del runtime de Next', () => {
    expect(devMarkers('a={refresh:e.refresh,hmrRefresh:e.hmrRefresh};s="next-hmr-refresh"')).toEqual([]);
    expect(devMarkers('NEXT_HMR_REFRESH_HEADER:function(){return s};l="because of an HMR update"')).toEqual([]);
    expect(devMarkers('typeof __REACT_DEVTOOLS_GLOBAL_HOOK__', ['turbopack:///[project]/node_modules/next/src/client/app-index.tsx'])).toEqual([]);
  });

  it('marca cada marcador en el código del chunk', () => {
    expect(devMarkers('require("next/dist/next-devtools/userspace/app")')).toEqual(['next-devtools']);
    expect(devMarkers('self.$RefreshReg$=require("react-refresh/runtime")')).toEqual(['react-refresh']);
    expect(devMarkers('window.__NEXT_HMR_CB=null')).toEqual(['__NEXT_HMR']);
    expect(devMarkers('import "./dev/hot-reloader/app/hot-reloader-app"')).toEqual(['hot-reloader']);
    expect(devMarkers('console.log("Dev Overlay ready")')).toEqual(['dev overlay']);
  });

  it('marca los módulos de desarrollo del .map', () => {
    expect(devMarkers('', ['turbopack:///[project]/node_modules/next/dist/next-devtools/dev-overlay/index.js'])).toEqual(['next-devtools', 'dev overlay']);
  });
});

describe('código de desarrollo en web/out/_next/static', () => {
  // En beforeAll y no al coleccionar: así 'devMarkers (función pura)' corre sin build.
  let chunks: string[] = [];
  beforeAll(() => {
    if (!fs.existsSync(staticDir)) throw new Error('falta web/out/_next/static: ejecuta `pnpm build` antes');
    chunks = jsChunks(staticDir);
  });

  it('hay chunks que revisar', () => {
    expect(chunks.length).toBeGreaterThan(0);
  });

  it('ningún chunk de producción contiene marcadores de desarrollo', () => {
    const found: string[] = [];
    for (const abs of chunks) {
      const code = fs.readFileSync(abs, 'utf8');
      for (const m of devMarkers(code, mapSources(abs) ?? [])) found.push(`${path.relative(staticDir, abs)}: «${m}»`);
    }
    expect(found, `código de desarrollo en el build de producción:\n${found.join('\n')}`).toEqual([]);
  });
});
