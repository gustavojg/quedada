import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Test estático de aislamiento (ARCHITECTURE §8, «solo A2A»): el código de `src/moderador/**` (sin sus tests)
 * no alcanza `src/agentes/**` ni `src/a2a/servidor.ts`, ni directa ni transitivamente. Cuenta también los
 * `import type`, los `export … from` y los `import()` dinámicos.
 */

const SRC = fileURLToPath(new URL('../', import.meta.url));
const MODERADOR = path.join(SRC, 'moderador');

const IMPORT = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;

function especificadores(fichero: string): string[] {
  const codigo = fs.readFileSync(fichero, 'utf8');
  return [...codigo.matchAll(IMPORT)].map((m) => (m[1] ?? m[2] ?? m[3])!);
}

/** Resuelve un import relativo `.js` al `.ts` del repo; los paquetes (sin `.`) no se siguen. */
function resolver(desde: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(desde), spec);
  for (const c of [base.replace(/\.js$/, '.ts'), base.replace(/\.js$/, '.tsx'), `${base}.ts`, path.join(base, 'index.ts'), base])
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  throw new Error(`${path.relative(SRC, desde)}: no se resuelve «${spec}»`);
}

const prohibido = (f: string) => {
  const rel = path.relative(SRC, f).split(path.sep).join('/');
  return rel.startsWith('agentes/') || rel === 'a2a/servidor.ts';
};

/** Recorre el grafo desde `inicio` y devuelve la primera cadena que llega a un módulo prohibido. */
function cadenaProhibida(inicio: string): string[] | null {
  const vistos = new Set<string>();
  const pila: string[][] = [[inicio]];
  while (pila.length) {
    const cadena = pila.pop()!;
    const f = cadena[cadena.length - 1]!;
    if (vistos.has(f)) continue;
    vistos.add(f);
    if (prohibido(f)) return cadena.map((x) => path.relative(SRC, x));
    for (const s of especificadores(f)) {
      const r = resolver(f, s);
      if (r) pila.push([...cadena, r]);
    }
  }
  return null;
}

function ficherosModerador(dir = MODERADOR): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return ficherosModerador(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe('aislamiento del moderador', () => {
  it('hay código del moderador que comprobar', () => {
    const nombres = ficherosModerador().map((f) => path.basename(f));
    expect(nombres).toEqual(expect.arrayContaining(['negociacion.ts', 'guardia.ts', 'bus.ts']));
  });

  it.each(ficherosModerador().map((f) => [path.relative(SRC, f), f]))(
    '%s no alcanza src/agentes/** ni src/a2a/servidor.ts',
    (_rel, f) => {
      expect(cadenaProhibida(f)).toBeNull();
    },
  );

  it('el detector no es trivial: ve la cadena de app.ts a a2a/servidor.ts y a agentes/', () => {
    expect(cadenaProhibida(path.join(SRC, 'app.ts'))).not.toBeNull();
    expect(cadenaProhibida(path.join(SRC, 'a2a/servidor.ts'))).toEqual(['a2a/servidor.ts']);
    expect(especificadores(path.join(SRC, 'agentes/cerebro.ts'))).toContain('../a2a/mensajes.js');
  });
});
