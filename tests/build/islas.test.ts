import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { isClient, mapSources } from './source-maps.js';

/**
 * `pnpm test:build`: patrón de islas. Ningún chunk de cliente (todos los .js de web/out/_next/static) lleva
 * un componente de servidor de web/src. Se mira el `.map` de cada chunk (`productionBrowserSourceMaps`) y,
 * por cada módulo de web/src que aparece:
 *   - un `.tsx` sin `'use client'` al principio es un componente de servidor que se ha colado (lo importa
 *     una isla, así que se ha vuelto cliente);
 *   - Frame.tsx y los ficheros de ruta de src/app (layout, page, not-found, template, default) son de
 *     servidor siempre: si aparecen, aunque lleven `'use client'`, se ha roto el marco de servidor.
 * Los `.ts` sin JSX (nav-state.ts, config.ts…) pueden ir en una isla. Las islas permitidas las lista
 * web/src/setup.test.ts («marco ligero»).
 */
const webDir = path.resolve('web');
const staticDir = path.join(webDir, 'out', '_next', 'static');

/** Ruta desde web/ (`src/ui/Frame.tsx`) de un source del .map, o null si no es de web/src. */
function webSrcModule(source: string): string | null {
  const s = source.replaceAll('\\', '/');
  const i = s.lastIndexOf('/web/src/');
  if (i < 0 || s.includes('/node_modules/')) return null;
  return s.slice(i + '/web/'.length).replace(/[?#].*$/, '');
}

const ALWAYS_SERVER = /^src\/(ui\/Frame\.tsx|app\/(.+\/)?(layout|page|not-found|template|default)\.tsx)$/;

/**
 * Módulos de servidor de web/src en un chunk. `readSource` devuelve el código del módulo (ruta desde web/)
 * o null si no existe. Pura respecto a sus argumentos.
 */
function serverModules(sources: readonly string[], readSource: (rel: string) => string | null): string[] {
  const out = new Set<string>();
  for (const s of sources) {
    const rel = webSrcModule(s);
    if (!rel) continue;
    if (ALWAYS_SERVER.test(rel)) {
      out.add(rel);
      continue;
    }
    if (!rel.endsWith('.tsx')) continue;
    const code = readSource(rel);
    if (code !== null && !isClient(code)) out.add(rel);
  }
  return [...out].sort();
}

function jsChunks(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) return jsChunks(abs);
    return e.name.endsWith('.js') ? [abs] : [];
  });
}

const readWeb = (rel: string) => {
  const abs = path.join(webDir, rel);
  return fs.existsSync(abs) ? fs.readFileSync(abs, 'utf8') : null;
};

describe('serverModules (datos sintéticos)', () => {
  const P = 'turbopack:///[project]/stacks/node-hono-next/template/web/';
  const files: Record<string, string> = {
    'src/ui/Nav.tsx': "'use client';\nexport function Nav() {}",
    'src/ui/Tarjeta.tsx': 'export function Tarjeta() {}',
    'src/ui/Frame.tsx': "'use client';\nexport function Frame() {}",
    'src/ui/nav-state.ts': 'export const x = 1;',
  };
  const read = (rel: string) => files[rel] ?? null;

  it('acepta islas use client y helpers .ts', () => {
    expect(serverModules([`${P}src/ui/Nav.tsx`, `${P}src/ui/nav-state.ts`, `${P}node_modules/next/dist/client/index.js`], read)).toEqual([]);
  });

  it('marca un componente de servidor colado en un chunk de cliente', () => {
    expect(serverModules([`${P}src/ui/Nav.tsx`, `${P}src/ui/Tarjeta.tsx`], read)).toEqual(['src/ui/Tarjeta.tsx']);
  });

  it('marca Frame.tsx y los ficheros de ruta aunque lleven use client', () => {
    expect(serverModules([`${P}src/ui/Frame.tsx`, `${P}src/app/page.tsx`, `${P}src/app/layout.tsx`, `${P}src/app/cuenta/page.tsx`], read)).toEqual([
      'src/app/cuenta/page.tsx',
      'src/app/layout.tsx',
      'src/app/page.tsx',
      'src/ui/Frame.tsx',
    ]);
  });

  it('ignora lo que no es de web/src', () => {
    expect(webSrcModule('turbopack:///[project]/node_modules/@astryxdesign/core/dist/web/src/x.tsx')).toBeNull();
    expect(webSrcModule(`${P}src/ui/Nav.tsx`)).toBe('src/ui/Nav.tsx');
  });
});

describe('islas en web/out/_next/static', () => {
  let chunks: string[] = [];
  beforeAll(() => {
    if (!fs.existsSync(staticDir)) throw new Error('falta web/out/_next/static: ejecuta `pnpm build` antes');
    chunks = jsChunks(staticDir);
  });

  it('las islas de web/src aparecen en los .map (el test ve los módulos propios)', () => {
    const seen = chunks.flatMap((c) => mapSources(c) ?? []).map(webSrcModule).filter(Boolean);
    expect(seen).toContain('src/ui/Nav.tsx');
  });

  it('ningún chunk de cliente contiene un componente de servidor de web/src', () => {
    const found: string[] = [];
    for (const abs of chunks) {
      for (const m of serverModules(mapSources(abs) ?? [], readWeb)) found.push(`${path.relative(staticDir, abs)}: ${m}`);
    }
    expect(found, `componentes de servidor en chunks de cliente (chunk: módulo):\n${found.join('\n')}`).toEqual([]);
  });
});
