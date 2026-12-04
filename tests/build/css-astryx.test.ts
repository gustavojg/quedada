import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { routeAssets } from '../../src/perf-budget.js';

/**
 * `pnpm test:build`: la purga de astryx.css (web/postcss-astryx-purga.cjs, registrada en
 * web/postcss.config.mjs) deja en la portada solo los estilos de los componentes de Astryx que importa
 * web/src, más la lista segura (reset, tokens, tema). Antes de la purga la portada cargaba 308 KB de CSS
 * (astryx.css entero, 273,9 KB); el umbral es el 60 % de eso.
 */
const webDir = path.resolve('web');
const require = createRequire(path.join(webDir, 'package.json'));

interface Purga {
  astryxImports(srcDir: string): string[];
  scanAstryxImports(srcDir: string): { components: string[]; rootNames: string[]; rootOpaque: boolean };
  resolveRootNames(coreDir: string, rootNames: string[]): { resolved: string[]; unresolved: string[] };
  usedClasses(coreDir: string, components: string[]): Set<string>;
  keepSelector(selector: string, used: Set<string>): boolean;
  purgeRoot(root: unknown, used: Set<string>): number;
  isAstryxCss(file: string | undefined): boolean;
  (opts?: { srcDir?: string; coreDir?: string }): { postcssPlugin: string; Once(root: unknown, helpers?: unknown): void };
}
interface PostcssLike {
  parse(css: string, opts?: { from?: string }): { toString(): string };
}
const purga = require('./postcss-astryx-purga.cjs') as Purga;
const postcss = require('postcss') as PostcssLike;

const astryxCss = require.resolve('@astryxdesign/core/astryx.css');
const coreDir = path.resolve(path.dirname(astryxCss), '..');
const hasClass = (css: string, cls: string) => new RegExp(`\\.${cls}(?![\\w-])`).test(css);

describe('purga de astryx.css (funciones puras)', () => {
  it('keepSelector conserva la lista segura y las clases usadas', () => {
    const used = new Set(['xusada1']);
    expect(purga.keepSelector('.xusada1', used)).toBe(true);
    expect(purga.keepSelector('.xotra22:hover', used)).toBe(false);
    expect(purga.keepSelector(':root, .xotra22', used)).toBe(true);
    expect(purga.keepSelector('[data-astryx-theme="neutral"]', used)).toBe(true);
    expect(purga.keepSelector('.astryx-layout-content', used)).toBe(true);
    expect(purga.keepSelector('.xotra22, .xusada1:focus', used)).toBe(true);
    expect(purga.keepSelector('.xotra22:has(> .astryx-layout-content)', used)).toBe(false);
    // Las comas de :is() no parten el selector; todas las clases StyleX de una parte tienen que estar.
    expect(purga.keepSelector('.xotra22:is(:not(:focus), :read-only)', used)).toBe(false);
    expect(purga.keepSelector('.xusada1:where(.xotra22:hover *)', used)).toBe(false);
    expect(purga.keepSelector('.xusada1:not(.xotra22)', used)).toBe(true);
  });

  it('purgeRoot quita las reglas sin uso y las @media vacías, y conserva capas, @property y @keyframes', () => {
    const css = [
      '@layer reset, astryx-base, astryx-theme;',
      '@layer astryx-base {',
      '  @property --x-gap { syntax: "*"; inherits: false;}',
      '  :root, .xtokens1{--color-a:red}',
      '  .xusada1{color:red}',
      '  .xsobra1{color:blue}',
      '  @media (min-width: 10px){ .xsobra2{color:green} }',
      '  @media (min-width: 20px){ .xusada1{color:pink} }',
      '  @keyframes xanima1 { from { opacity: 0 } to { opacity: 1 } }',
      '}',
    ].join('\n');
    const root = postcss.parse(css);
    expect(purga.purgeRoot(root, new Set(['xusada1']))).toBe(2);
    const out = root.toString();
    expect(out).toContain('@layer reset, astryx-base, astryx-theme;');
    expect(out).toContain('@property --x-gap');
    expect(out).toContain(':root, .xtokens1');
    expect(out).toContain('.xusada1{color:red}');
    expect(out).toContain('@media (min-width: 20px)');
    expect(out).toContain('@keyframes xanima1');
    expect(out).not.toContain('xsobra');
    expect(out).not.toContain('min-width: 10px');
  });

  it('solo actúa sobre astryx.css de @astryxdesign/core', () => {
    expect(purga.isAstryxCss(astryxCss)).toBe(true);
    expect(purga.isAstryxCss(path.join(webDir, 'src/app/globals.css'))).toBe(false);
    expect(purga.isAstryxCss(undefined)).toBe(false);
  });

  it('falla de forma clara si no puede leer los fuentes', () => {
    const root = postcss.parse('.xusada1{color:red}', { from: astryxCss });
    expect(() => purga({ srcDir: path.join(webDir, 'no-existe') }).Once(root)).toThrow(/postcss-astryx-purga: no puedo leer los fuentes/);
    let err: unknown;
    try {
      purga({ srcDir: path.join(webDir, 'no-existe') }).Once(root);
    } catch (e) {
      err = e;
    }
    expect((err as Error).cause).toMatchObject({ code: 'ENOENT' });
  });

  it('lee los componentes que importa web/src', () => {
    // La portada dejó de usar Card (corte 4); Heading y Text siguen en todas las pantallas.
    expect(purga.astryxImports(path.join(webDir, 'src'))).toEqual(expect.arrayContaining(['Heading', 'Text']));
  });

  it('un reexportador (AstryxMarco) solo cuenta los nombres que alguien importa de él', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'purga-'));
    try {
      fs.writeFileSync(
        path.join(dir, 'AstryxMarco.tsx'),
        "'use client';\nexport { AppShell } from '@astryxdesign/core/AppShell';\nexport { Theme } from '@astryxdesign/core/theme';\n",
      );
      fs.writeFileSync(
        path.join(dir, 'page.tsx'),
        "/** Ejemplo: import { AppShell } from './AstryxMarco'; */\n// import { Theme } from './AstryxMarco';\nimport { Card } from '@astryxdesign/core/Card';\nconst u = 'http://x';\n",
      );
      expect(purga.astryxImports(dir)).toEqual(['Card']);
      fs.writeFileSync(path.join(dir, 'layout.tsx'), "import { Theme as T } from './AstryxMarco';\nconst B = await import('@astryxdesign/core/Banner');\n");
      expect(purga.astryxImports(dir)).toEqual(['Banner', 'Card', 'theme']);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  describe('formas de import de Astryx', () => {
    let dir = '';
    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'purga-formas-'));
    });
    afterEach(() => {
      fs.rmSync(dir, { recursive: true, force: true });
    });
    const scan = (code: string) => {
      fs.writeFileSync(path.join(dir, 'page.tsx'), code);
      return purga.scanAstryxImports(dir);
    };

    it('cuenta `import … from` de una subruta', () => {
      expect(scan("import { Card } from '@astryxdesign/core/Card';\n").components).toEqual(['Card']);
    });

    it('cuenta `import` solo de efecto secundario, pero no reset.css ni astryx.css', () => {
      expect(scan("import '@astryxdesign/core/Banner';\n").components).toEqual(['Banner']);
      expect(scan("import '@astryxdesign/core/reset.css';\nimport \"@astryxdesign/core/astryx.css\";\n").components).toEqual([]);
    });

    it('cuenta `import()` dinámico de una subruta', () => {
      expect(scan("const m = await import('@astryxdesign/core/Table');\n").components).toEqual(['Table']);
    });

    it('recoge los nombres importados desde la raíz', () => {
      const r = scan("import { Card, Heading as H, type CardProps } from '@astryxdesign/core';\n");
      expect(r.rootNames).toEqual(['Card', 'Heading']);
      expect(r.rootOpaque).toBe(false);
      expect(r.components).toEqual([]);
    });

    it('marca como opaco `import * as`, el import por defecto y el import() de la raíz', () => {
      expect(scan("import * as A from '@astryxdesign/core';\n").rootOpaque).toBe(true);
      expect(scan("import A from '@astryxdesign/core';\n").rootOpaque).toBe(true);
      expect(scan("const A = await import('@astryxdesign/core');\n").rootOpaque).toBe(true);
    });

    it('no cuenta `import type`, reexportaciones de la raíz ni imports citados en comentarios', () => {
      const r = scan(
        [
          "import type { Card } from '@astryxdesign/core';",
          "export { Heading } from '@astryxdesign/core';",
          "/** import { Text } from '@astryxdesign/core'; import '@astryxdesign/core/Banner'; */",
          "// import * as A from '@astryxdesign/core';",
          "// import '@astryxdesign/core/Table';",
          '',
        ].join('\n'),
      );
      expect(r).toEqual({ components: [], rootNames: [], rootOpaque: false });
    });
  });

  describe('plugin: avisa en vez de fallar', () => {
    let dir = '';
    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'purga-plugin-'));
      vi.spyOn(console, 'warn').mockImplementation(() => {});
    });
    afterEach(() => {
      vi.restoreAllMocks();
      fs.rmSync(dir, { recursive: true, force: true });
    });
    const run = (code: string) => {
      fs.writeFileSync(path.join(dir, 'page.tsx'), code);
      const root = postcss.parse('.xusada1{color:red} .xsobra1{color:blue}', { from: astryxCss });
      const helpers = { result: { warn: vi.fn() } };
      expect(() => purga({ srcDir: dir, coreDir }).Once(root, helpers)).not.toThrow();
      return { css: root.toString(), warn: helpers.result.warn };
    };
    const msgs = (warn: ReturnType<typeof vi.fn>) => warn.mock.calls.map((c) => String(c[0])).join('\n');

    it('sin imports de Astryx no lanza, avisa y deja el CSS entero', () => {
      const { css, warn } = run("export const x = 1;\n");
      expect(css).toContain('.xusada1{color:red}');
      expect(css).toContain('.xsobra1{color:blue}');
      expect(msgs(warn)).toContain('ningún componente');
      expect(console.warn).toHaveBeenCalled();
    });

    it('con cero imports de Astryx el plugin no lanza y deja astryx.css sin purgar', () => {
      fs.writeFileSync(path.join(dir, 'page.tsx'), "import { x } from './x';\nexport default function Page() { return x; }\n");
      const original = fs.readFileSync(astryxCss, 'utf8');
      const root = postcss.parse(original, { from: astryxCss });
      const helpers = { result: { warn: vi.fn() } };
      expect(() => purga({ srcDir: dir, coreDir }).Once(root, helpers)).not.toThrow();
      expect(root.toString()).toBe(original);
      expect(helpers.result.warn).toHaveBeenCalledTimes(1);
    });

    it('con un nombre de la raíz sin resolver avisa citándolo y deja el CSS entero', () => {
      const { css, warn } = run("import { NoExisteXyz } from '@astryxdesign/core';\n");
      expect(css).toContain('.xsobra1{color:blue}');
      expect(msgs(warn)).toContain('NoExisteXyz');
    });

    it('con `import * as` de la raíz avisa y deja el CSS entero', () => {
      const { css, warn } = run("import * as A from '@astryxdesign/core';\n");
      expect(css).toContain('.xsobra1{color:blue}');
      expect(warn).toHaveBeenCalled();
    });

    it('con un import por efecto de una subruta purga sin avisar', () => {
      const { css, warn } = run("import '@astryxdesign/core/Card';\n");
      expect(css).not.toContain('xsobra1');
      expect(warn).not.toHaveBeenCalled();
    });

    it('con un nombre de la raíz que es un componente lo resuelve, purga y no avisa', () => {
      const { css, warn } = run("import { Card } from '@astryxdesign/core';\n");
      expect(css).not.toContain('xsobra1');
      expect(warn).not.toHaveBeenCalled();
    });
  });

  it('resolveRootNames resuelve un nombre si existe dist/<Nombre>/index.js', () => {
    expect(purga.resolveRootNames(coreDir, ['Card'])).toEqual({ resolved: ['Card'], unresolved: [] });
    expect(purga.resolveRootNames(coreDir, ['NoExisteXyz'])).toEqual({ resolved: [], unresolved: ['NoExisteXyz'] });
  });
});

describe('CSS de la portada tras la purga (web/out)', () => {
  let css = '';
  let html = '';
  let original = '';
  let used = new Set<string>();
  beforeAll(() => {
    if (!fs.existsSync(path.join(webDir, 'out', 'index.html'))) throw new Error('falta web/out: ejecuta `pnpm build` antes');
    const home = routeAssets(webDir).find((r) => r.route === '/');
    css = (home?.css ?? []).map((a) => fs.readFileSync(path.join(webDir, 'out', a.file), 'utf8')).join('\n');
    html = fs.readFileSync(path.join(webDir, 'out', 'index.html'), 'utf8');
    original = fs.readFileSync(astryxCss, 'utf8');
    used = purga.usedClasses(coreDir, purga.astryxImports(path.join(webDir, 'src')));
  });

  it('pesa menos del 60 % de los 308 KB de antes', () => {
    expect(Buffer.byteLength(css)).toBeLessThan(0.6 * 308 * 1024);
  });

  it('conserva las clases StyleX que usa el HTML de la portada (Heading, Text, Card…)', () => {
    const inHtml = new Set([...html.matchAll(/class="([^"]*)"/g)].flatMap((m) => (m[1] ?? '').split(/\s+/)).filter((c) => /^x[a-z0-9]{4,9}$/.test(c)));
    const styled = [...inHtml].filter((c) => hasClass(original, c));
    expect(styled.length, 'la portada no usa clases de astryx.css').toBeGreaterThan(0);
    expect(styled.filter((c) => !hasClass(css, c))).toEqual([]);
  });

  it('conserva las clases de los componentes que importa web/src', () => {
    const styled = [...used].filter((c) => hasClass(original, c));
    expect(styled.filter((c) => !hasClass(css, c))).toEqual([]);
  });

  it('no trae reglas de componentes que web/src no importa (Table, Carousel)', () => {
    for (const c of ['Table', 'Carousel']) {
      const only = [...purga.usedClasses(coreDir, [c])].filter((x) => !used.has(x) && hasClass(original, x));
      expect(only.length, `${c} no tiene clases propias en astryx.css`).toBeGreaterThan(0);
      expect(only.filter((x) => hasClass(css, x)), c).toEqual([]);
    }
  });

  it('mantiene el reset y el tema neutro', () => {
    expect(css).toMatch(/@layer reset/);
    expect(css).toMatch(/\[data-astryx-theme=("neutral"|neutral)\]/);
  });
});
