import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createElement, type ReactElement } from 'react';
import { prerender } from 'react-dom/static';
import { describe, expect, it } from 'vitest';
import { APP_NAME, NAV } from './config';
import { Frame } from './ui/Frame';

// vitest corre desde web/: las rutas se resuelven contra el cwd para no depender de import.meta.
const web = process.cwd();
const read = (p: string) => readFileSync(join(web, p), 'utf8');

describe('instalación de Astryx', () => {
  const pkg = JSON.parse(read('package.json')) as {
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  const exact = (v: string | undefined) => typeof v === 'string' && /^\d+\.\d+\.\d+(-[\w.]+)?$/.test(v);

  it('lista los paquetes de Astryx con versión exacta', () => {
    for (const name of ['@astryxdesign/core', '@stylexjs/stylex', '@astryxdesign/theme-neutral', 'next', 'react', 'react-dom']) {
      expect(exact(pkg.dependencies[name]), name).toBe(true);
    }
    expect(exact(pkg.devDependencies['@astryxdesign/cli']), '@astryxdesign/cli').toBe(true);
  });

  it('next.config.ts conserva el export estático y no compila StyleX', () => {
    const cfg = read('next.config.ts');
    expect(cfg).toContain("output: 'export'");
    expect(cfg).toContain('trailingSlash: true');
    expect(cfg).not.toMatch(/^import .*stylex/im);
    for (const f of ['babel.config.js', 'babel.config.cjs', '.babelrc']) expect(existsSync(join(web, f)), f).toBe(false);
  });

  it('globals.css importa reset, astryx y tema precompilados', () => {
    const css = read('src/app/globals.css');
    for (const s of ['@astryxdesign/core/reset.css', '@astryxdesign/core/astryx.css', '@astryxdesign/theme-neutral/theme.css']) {
      expect(css).toContain(s);
    }
  });

  it('web/AGENTS.md existe y no está vacío', () => {
    expect(existsSync(join(web, 'AGENTS.md'))).toBe(true);
    expect(read('AGENTS.md').trim().length).toBeGreaterThan(0);
  });
});

describe('build ligero', () => {
  it('(a) package.json declara un browserslist moderno, sin ie, op_mini ni cuotas de uso', () => {
    const { browserslist } = JSON.parse(read('package.json')) as { browserslist?: string[] };
    expect(Array.isArray(browserslist) && browserslist.length > 0, 'browserslist').toBe(true);
    for (const q of browserslist ?? []) {
      expect(q, q).not.toMatch(/\bie\b|op_mini|>\s*0?\.\d+%|>\s*\d+%/i);
    }
    // Equivalente a Baseline «Widely available» (o lo que diga el .mwgrc del producto).
    expect(browserslist).toEqual(expect.arrayContaining(['chrome >= 111', 'firefox >= 111', 'safari >= 16.4']));
  });

  it('(b) la config de producción de next.config.ts exporta estático con source maps', async () => {
    const { default: config } = (await import('../next.config')) as { default: (phase: string) => Record<string, unknown> };
    const prod = config('phase-production-build');
    expect(prod).toMatchObject({ output: 'export', trailingSlash: true, productionBrowserSourceMaps: true, images: { unoptimized: true } });
  });

  it('(c) globals.css no importa Figtree entero y sus @font-face usan font-display: swap', () => {
    const css = read('src/app/globals.css');
    expect(css).not.toMatch(/@import\s+["']@fontsource-variable\/figtree(\/index\.css|\/wght\.css|\/wght-italic\.css)?["']/);
    for (const face of css.match(/@font-face\s*{[^}]*}/g) ?? []) expect(face).toMatch(/font-display:\s*swap/);
  });

  it('(i) globals.css declara Bricolage Grotesque y JetBrains Mono con @font-face propio, swap, woff2 existentes y sin CDN', () => {
    const css = read('src/app/globals.css');
    const faces = css.match(/@font-face\s*{[^}]*}/g) ?? [];
    const esperadas = [
      ['Bricolage Grotesque', 'BricolageGrotesque-Variable-latin.woff2'],
      ['JetBrains Mono', 'JetBrainsMono-Variable-latin.woff2'],
    ];
    for (const [familia, fichero] of esperadas) {
      const face = faces.find((f) => f.includes(`font-family: "${familia}"`) || f.includes(`font-family: '${familia}'`));
      expect(face, familia).toBeDefined();
      expect(face).toMatch(/font-display:\s*swap/);
      const ruta = face?.match(/src:\s*url\((["'])(\/fonts\/[^"')]+\.woff2)\1\)/)?.[2];
      expect(ruta, `${familia} src`).toBe(`/fonts/${fichero}`);
      expect(existsSync(join(web, 'public', ruta as string))).toBe(true);
    }
    expect(css).not.toMatch(/https?:\/\//);
    expect(css).not.toMatch(/\/\/fonts\.googleapis|fonts\.gstatic|@import\s+url\(/);
    const imports = css.match(/@import[^;]*;/g) ?? [];
    for (const i of imports) expect(i).toMatch(/@astryxdesign\//);
    expect(imports).toHaveLength(3);
    expect(css).not.toMatch(/hasta que se a[ñn]adan sus woff2/);
  });

  it('(d) layout.tsx carga solo la WOFF2 latina con next/font/local: preload y font-display swap', () => {
    const src = read('src/app/layout.tsx');
    expect(src).toContain("from 'next/font/local'");
    expect(src).toMatch(/figtree-latin-wght-normal\.woff2/);
    expect(src).not.toMatch(/(latin-ext|italic)[\w-]*\.woff2/);
    expect(src).toMatch(/display:\s*'swap'/);
    expect(src).not.toMatch(/preload:\s*false/);
  });

  it('(e) la WOFF2 que referencia layout.tsx existe tras instalar dependencias', () => {
    const rel = read('src/app/layout.tsx').match(/src:\s*'([^']+\.woff2)'/)?.[1];
    expect(rel, 'layout.tsx sin src: de localFont con una .woff2').toBeTruthy();
    const file = resolve(web, 'src/app', rel ?? '');
    const installed = existsSync(join(web, 'node_modules'));
    expect(existsSync(file), installed ? `no existe ${file}: ruta rota o @fontsource-variable/figtree mal instalado` : `no existe ${file}: ejecuta pnpm install`).toBe(true);
  });

  it('(f) las cifras de astryx.css coinciden', () => {
    // STACK.md vive en la fábrica (stacks/node-hono-next/); en un producto copiado de la plantilla no existe.
    // ~34 KB en br era astryx.css entero; con la purga (postcss-astryx-purga.cjs) quedan ~94 KB / ~14 KB en br.
    const docs = ['src/app/globals.css', '../README.md', '../README.es.md', '../../STACK.md'].filter((f) => existsSync(join(web, f)));
    for (const f of docs) for (const old of ['~30 KB', '~34 KB']) expect(read(f), f).not.toContain(old);
    for (const f of ['src/app/globals.css', '../README.es.md']) expect(read(f), f).toContain('~14 KB');
  });

  it('(h) la cabecera móvil reserva su espacio antes de hidratar (CLS, tests/e2e/cls-movil.spec.ts)', () => {
    const css = read('src/app/globals.css');
    // Con JS el HTML de servidor ya pinta el estado plegado (botón visible, lista oculta); sin JS, la lista.
    const block = /@media\s*\(scripting:\s*enabled\)\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(block, 'falta @media (scripting: enabled) en globals.css').not.toBe('');
    expect(block).toMatch(/\.sf-nav__toggle\s*\{[^}]*display:\s*block/);
    expect(block).toMatch(/\.sf-nav__toggle\[aria-expanded="false"\]\s*\+\s*\.sf-nav__list\s*\{[^}]*display:\s*none/);
    // Fuera de la media query el botón sigue oculto por defecto (sin JS no hay nada que desplegar).
    expect(css).toMatch(/\.sf-nav__toggle\s*\{[^}]*display:\s*none/);
    // En ancho la lista vuelve a verse también sin hidratar.
    expect(css).toMatch(/@container[^{]*\{[\s\S]*\.sf-nav__toggle\[aria-expanded="false"\]\s*\+\s*\.sf-nav__list/);
  });

  it('(g) postcss.config.mjs registra la purga de astryx.css', () => {
    expect(existsSync(join(web, 'postcss-astryx-purga.cjs'))).toBe(true);
    expect(read('postcss.config.mjs')).toMatch(/postcss-astryx-purga\.cjs/);
  });
});

describe('marco ligero', () => {
  // Directiva 'use client' al principio del fichero (tras comentarios), no menciones en el código.
  const isClient = (src: string) => /^\s*(?:(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)\s*)*['"]use client['"]/.test(src);
  // Lista blanca de islas: añadir otra es una decisión visible en este test (y en el presupuesto de bundle).
  // AstryxMarco.tsx es el reexportador del marco de cliente de Astryx (solo pesa si alguien lo importa) y
  // NavDiferido.tsx la plantilla de isla diferida con next/dynamic (la portada no la usa).
  // BotonesPortada.tsx es la isla de los botones de la portada («Quedada rápida» y «Crear una quedada»).
  // MesaIsla.tsx y NuevaIsla.tsx son las islas de /mesa/<id>/ y /nueva/. Hilo.tsx, Marcador.tsx y Billete.tsx
  // son composiciones sin estado que pinta la isla de la mesa con lo que llega por SSE: al importarlas una
  // isla viajan al cliente, así que llevan 'use client' (frontera explícita; tests/build/islas.test.ts).
  // AgentesIsla.tsx, editar/EditarAgenteIsla.tsx y nuevo/NuevoAgenteIsla.tsx son las islas de /agentes/,
  // /agentes/<id>/ y /agentes/nuevo/. TarjetaPersona.tsx (tarjeta y diálogo de borrar), FormAgente.tsx y
  // EtiquetasLineasRojas.tsx son composiciones que pintan esas islas (FormAgente, diferido con lazy).
  // aprobar/AprobarIsla.tsx es la isla de /aprobar/<id>/ (lee y borra el #t= del enlace y vota con Bearer).
  // FormMotivos.tsx es el formulario de «No me vale» (chips de motivo y comentario) que comparten /aprobar y
  // la mesa; lo cargan diferido con import(). EstadoAprobacion.tsx (votos por agente y voto desde la mesa),
  // EnlacesAprobacion.tsx («Copiar enlace», tokens solo en sessionStorage) y BotonesAccion.tsx («Copiar para
  // WhatsApp» y «Añadir al calendario») son composiciones de la aprobación que la isla de la mesa pide con import().
  // historial/HistorialIsla.tsx es la isla de /historial/ (lista de quedadas: tabla en escritorio y tarjetas
  // en móvil); /historial/<id>/ reutiliza la isla de la mesa en solo lectura.
  const ISLANDS = [
    'src/app/BotonesPortada.tsx',
    'src/app/agentes/AgentesIsla.tsx',
    'src/app/agentes/editar/EditarAgenteIsla.tsx',
    'src/app/agentes/nuevo/NuevoAgenteIsla.tsx',
    'src/app/aprobar/AprobarIsla.tsx',
    'src/app/historial/HistorialIsla.tsx',
    'src/app/mesa/MesaIsla.tsx',
    'src/app/nueva/NuevaIsla.tsx',
    'src/ui/AstryxMarco.tsx',
    'src/ui/Billete.tsx',
    'src/ui/BotonesAccion.tsx',
    'src/ui/DemoPortada.tsx',
    'src/ui/DemoViva.tsx',
    'src/ui/EnlacesAprobacion.tsx',
    'src/ui/EstadoAprobacion.tsx',
    'src/ui/EtiquetasLineasRojas.tsx',
    'src/ui/FormAgente.tsx',
    'src/ui/FormMotivos.tsx',
    'src/ui/Hilo.tsx',
    'src/ui/Marcador.tsx',
    'src/ui/Nav.tsx',
    'src/ui/NavDiferido.tsx',
    'src/ui/TarjetaPersona.tsx',
  ];

  it('Frame.tsx es un componente de servidor sin AppShell, TopNav ni proveedores de cliente de Astryx', () => {
    const src = read('src/ui/Frame.tsx');
    expect(isClient(src), 'Frame.tsx con use client').toBe(false);
    expect(src).not.toMatch(/import[^;]*\b(AppShell|TopNav)\b/);
    // Theme, InternationalizationProvider y Layout de @astryxdesign/core 0.7.16 son 'use client'.
    expect(src).not.toMatch(/from\s+['"]@astryxdesign\/core\/(theme|i18n|Layout|AppShell|TopNav)['"]/);
  });

  it('las islas use client de web/src son las de la lista blanca, y Nav no importa TopNav', () => {
    const files = readdirSync(join(web, 'src'), { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.(ts|tsx)$/.test(f))
      .map((f) => join('src', f).replaceAll('\\', '/'))
      .sort();
    expect(files.filter((f) => isClient(read(f)))).toEqual(ISLANDS);
    expect(read('src/ui/Nav.tsx')).not.toMatch(/@astryxdesign\/core\/TopNav/);
  });

  it('AstryxMarco.tsx reexporta el marco de Astryx con imports directos, sin barrel ni export *', () => {
    const src = read('src/ui/AstryxMarco.tsx');
    expect(isClient(src)).toBe(true);
    expect(src).not.toMatch(/from\s+['"]@astryxdesign\/core['"]/);
    expect(src).not.toMatch(/export\s+\*/);
    for (const name of ['AppShell', 'TopNav', 'Theme', 'Layout', 'InternationalizationProvider']) expect(src, name).toMatch(new RegExp(`\\b${name}\\b`));
  });

  it('NavDiferido.tsx es una isla con next/dynamic y la portada no la carga', () => {
    expect(read('src/ui/NavDiferido.tsx')).toMatch(/from\s+['"]next\/dynamic['"]/);
    expect(read('src/ui/NavDiferido.tsx')).toMatch(/import\(['"]\.\/Nav['"]\)/);
    for (const f of ['src/app/layout.tsx', 'src/app/page.tsx', 'src/ui/Frame.tsx']) expect(read(f), f).not.toMatch(/from\s+['"][^'"]*(NavDiferido|AstryxMarco)['"]/);
  });
});

describe('páginas /nueva/ y /mesa/<id>/', () => {
  // Las islas cargan Heading, Text y las composiciones con React.lazy: prerender (react-dom/static) espera a
  // que se resuelvan, como el export estático del build; renderToStaticMarkup pintaría solo los fallbacks.
  const pagina = async (ruta: 'nueva' | 'mesa') => {
    const { default: Page } = (await import(`./app/${ruta}/page.tsx`)) as { default: () => ReactElement };
    const { prelude } = await prerender(createElement(Frame, { brand: APP_NAME, nav: NAV, children: createElement(Page) }));
    return new Response(prelude).text();
  };

  it('NAV lleva «Nueva quedada» a /nueva/', () => {
    expect(NAV).toContainEqual({ href: '/nueva/', label: 'Nueva quedada' });
  });

  it('NAV lleva «Mis agentes» a /agentes/, después de «Nueva quedada»', () => {
    expect(NAV).toContainEqual({ href: '/agentes/', label: 'Mis agentes' });
    expect(NAV.findIndex((n) => n.href === '/agentes/')).toBe(NAV.findIndex((n) => n.href === '/nueva/') + 1);
  });

  it('NAV lleva «Historial» a /historial/, después de «Mis agentes»', () => {
    expect(NAV).toContainEqual({ href: '/historial/', label: 'Historial' });
    expect(NAV.findIndex((n) => n.href === '/historial/')).toBe(NAV.findIndex((n) => n.href === '/agentes/') + 1);
  });

  it.each(['nueva', 'mesa'] as const)('/%s/ es de servidor, se pinta bajo Frame y sin estilos sueltos', async (ruta) => {
    expect(read(`src/app/${ruta}/page.tsx`)).not.toMatch(/^\s*['"]use client['"]/);
    const html = await pagina(ruta);
    expect(html).toMatch(/<main[^>]*id="contenido"/);
    expect(html).toContain('href="/nueva/"');
    expect(html).not.toContain('style=');
    expect(html).not.toContain('<style');
  });

  it('/nueva/ arranca con esqueletos de agentes y de fines de semana, y «Empezar» desactivado', async () => {
    const html = await pagina('nueva');
    expect(html).toMatch(/<h1[^>]*>(?:(?!<\/h1>).)*Nueva quedada/s);
    expect(html).toContain('sf-elegir--cargando');
    expect(html).toContain('Empezar');
    expect(html).toMatch(/<button[^>]*aria-disabled="true"[^>]*>|<button[^>]*disabled=""/);
  });

  it('/mesa/ arranca en carga: «Preparando la mesa…» y línea de rondas en gris', async () => {
    const html = await pagina('mesa');
    expect(html).toContain('Preparando la mesa…');
    expect(html).toContain('sf-linea-rondas');
  });

  it('/mesa/: «Marcador» controla un id que existe y no choca con el id por defecto de <Marcador>', async () => {
    const html = await pagina('mesa');
    const destino = html.match(/<button[^>]*sf-mesa__abrir-marcador[^>]*aria-controls="([^"]+)"/)?.[1];
    expect(destino).toBeDefined();
    expect(html.split(`id="${destino}"`).length - 1).toBe(1);
    const { Marcador } = await import('./ui/Marcador');
    const marcador = await new Response(
      (await prerender(createElement(Marcador, { ronda: 1, maxRondas: 6, participantes: [], propuestas: [], elegida: null }))).prelude,
    ).text();
    expect(marcador).toContain('id="marcador"');
    expect(marcador).not.toContain(`id="${destino}"`);
    expect(html.split('id="marcador"').length - 1).toBeLessThanOrEqual(1);
  });

  it('validación de la selección: 2 o 3 agentes', async () => {
    const { estadoSeleccion } = await import('./app/nueva/NuevaIsla');
    expect(estadoSeleccion(0)).toEqual({ valida: false, texto: 'Elige 2 o 3 agentes (llevas 0)' });
    expect(estadoSeleccion(1)).toEqual({ valida: false, texto: 'Elige 2 o 3 agentes (llevas 1)' });
    expect(estadoSeleccion(2)).toEqual({ valida: true, texto: '2 de 3 elegidos' });
    expect(estadoSeleccion(3)).toEqual({ valida: true, texto: '3 de 3 elegidos' });
    expect(estadoSeleccion(4)).toEqual({ valida: false, texto: 'Elige 2 o 3 agentes (llevas 4)' });
  });

  it('la isla de la mesa lee el id de /mesa/<id>/', async () => {
    const { idDeRuta } = await import('./app/mesa/MesaIsla');
    expect(idDeRuta('/mesa/abc_-1/')).toBe('abc_-1');
    expect(idDeRuta('/mesa/abc')).toBe('abc');
    expect(idDeRuta('/historial/abc/')).toBe('abc');
    expect(idDeRuta('/mesa/')).toBeNull();
    expect(idDeRuta('/mesa/a/b/')).toBeNull();
  });
});

describe('src/lib es puro', () => {
  it('no importa React, Next ni @astryxdesign (lo importa el servidor)', () => {
    const files = readdirSync(join(web, 'src/lib'), { recursive: true, encoding: 'utf8' }).filter((f) => /\.ts$/.test(f));
    for (const f of files) expect(read(join('src/lib', f)), f).not.toMatch(/from\s+['"](react|next|@astryxdesign)/);
  });
});
