import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { routeAssets } from '../../src/perf-budget.js';
import { mapSources } from './source-maps.js';

/**
 * `pnpm test:build`: la portada no carga el marco de cliente de Astryx que no usa. En @astryxdesign/core
 * 0.7.16, AppShell, TopNav, Theme, Layout e InternationalizationProvider son módulos 'use client' que
 * arrastraban ~240 KB de JS (ADR 0020, «Antes»); el marco de la plantilla es de servidor (src/ui/Frame.tsx).
 * Si un producto los necesita, los importa de src/ui/AstryxMarco.tsx y este test los deja pasar en las
 * rutas cuyo árbol de servidor los importa.
 *
 * Se mira el `.map` de cada chunk JS que carga la portada. Un módulo «del marco» es el fichero principal del
 * componente (p. ej. dist/Layout/Layout.js), no sus contextos ni sus estilos: Card importa
 * Layout/container.stylex.js y eso no es usar Layout.
 */
const webDir = path.resolve('web');

const MARCO: Record<string, RegExp> = {
  AppShell: /@astryxdesign\/core\/dist\/AppShell\/AppShell\.js$/,
  TopNav: /@astryxdesign\/core\/dist\/TopNav\/TopNav[A-Za-z]*\.js$/,
  Theme: /@astryxdesign\/core\/dist\/theme\/(Theme|MediaTheme)\.js$/,
  Layout: /@astryxdesign\/core\/dist\/Layout\/Layout(Header|Footer|Content|Panel)?\.js$/,
  InternationalizationProvider: /@astryxdesign\/core\/dist\/i18n\/InternationalizationProvider\.js$/,
};

/** Componentes del marco que importa un fuente: de AstryxMarco (`{ Theme }`) o directos (`@astryxdesign/core/Layout`). */
function marcoImports(code: string): string[] {
  const out = new Set<string>();
  for (const m of code.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"][^'"]*AstryxMarco['"]/g)) {
    for (const name of (m[1] ?? '').split(',').map((s) => s.trim().split(/\s+as\s+/)[0]?.trim() ?? '')) if (name in MARCO) out.add(name);
  }
  for (const m of code.matchAll(/from\s*['"]@astryxdesign\/core\/(AppShell|TopNav|theme|Layout|i18n)['"]/g)) {
    out.add({ theme: 'Theme', i18n: 'InternationalizationProvider' }[m[1] ?? ''] ?? m[1] ?? '');
  }
  return [...out].sort();
}

/** Módulos del marco de Astryx en `sources` que no están en `usados`, como `Nombre: source`. Pura. */
function marcoNoUsado(sources: readonly string[], usados: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (const s of sources) {
    for (const [name, re] of Object.entries(MARCO)) if (!usados.has(name) && re.test(s)) out.push(`${name}: ${s.slice(s.indexOf('@astryxdesign/'))}`);
  }
  return out.sort();
}

describe('marco de Astryx (datos sintéticos)', () => {
  const nm = 'turbopack:///[project]/node_modules/.pnpm/x/node_modules/@astryxdesign/core/dist';

  it('marca AppShell, TopNav, Theme, Layout e InternationalizationProvider si la ruta no los usa', () => {
    const src = [
      `${nm}/AppShell/AppShell.js`,
      `${nm}/TopNav/TopNavItem.js`,
      `${nm}/theme/Theme.js`,
      `${nm}/Layout/Layout.js`,
      `${nm}/i18n/InternationalizationProvider.js`,
    ];
    expect(marcoNoUsado(src, new Set()).map((s) => s.split(':')[0])).toEqual(['AppShell', 'InternationalizationProvider', 'Layout', 'Theme', 'TopNav']);
    expect(marcoNoUsado(src, new Set(['Theme', 'Layout', 'AppShell', 'TopNav', 'InternationalizationProvider']))).toEqual([]);
  });

  it('no marca contextos, estilos ni hooks que importan otros componentes', () => {
    const src = [`${nm}/Layout/container.stylex.js`, `${nm}/theme/useTheme.js`, `${nm}/theme/tokens.stylex.js`, `${nm}/i18n/InternationalizationContext.js`];
    expect(marcoNoUsado(src, new Set())).toEqual([]);
  });

  it('lee los usos desde AstryxMarco y los imports directos', () => {
    expect(marcoImports("import { Theme, Layout as L } from '../ui/AstryxMarco';")).toEqual(['Layout', 'Theme']);
    expect(marcoImports("import { AppShell } from '@astryxdesign/core/AppShell';")).toEqual(['AppShell']);
    expect(marcoImports("import { Card } from '@astryxdesign/core/Card';")).toEqual([]);
  });
});

describe('portada sin marco de cliente de Astryx (web/out)', () => {
  let sources: string[] = [];
  let usados = new Set<string>();
  beforeAll(() => {
    if (!fs.existsSync(path.join(webDir, 'out', 'index.html'))) throw new Error('falta web/out: ejecuta `pnpm build` antes');
    const home = routeAssets(webDir).find((r) => r.route === '/');
    sources = (home?.js ?? []).flatMap((a) => mapSources(path.join(webDir, 'out', a.file)) ?? []);
    // Árbol de servidor de la portada: lo que pinta / (layout, página y marco).
    const tree = ['src/app/layout.tsx', 'src/app/page.tsx', 'src/ui/Frame.tsx'].map((f) => fs.readFileSync(path.join(webDir, f), 'utf8'));
    usados = new Set(tree.flatMap(marcoImports));
  });

  it('los chunks de la portada tienen mapas con módulos de Astryx', () => {
    expect(sources.some((s) => s.includes('@astryxdesign/core/dist/'))).toBe(true);
  });

  it('ningún chunk de la portada trae AppShell, TopNav, Theme, Layout ni InternationalizationProvider sin usarlos', () => {
    const found = marcoNoUsado(sources, usados);
    expect(found, `marco de cliente de Astryx en la portada:\n${found.join('\n')}`).toEqual([]);
  });
});
