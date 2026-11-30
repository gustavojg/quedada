import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { prerender } from 'react-dom/static';
import { describe, expect, it } from 'vitest';
import { APP_NAME, NAV } from '../config';
import { PROMESA, TITULAR } from '../lib/site';
import { Frame } from '../ui/Frame';
import NotFound from './not-found';
import Home from './page';

const DEMO = JSON.parse(readFileSync(join(process.cwd(), '../content/demo/ejemplo.json'), 'utf8')) as { max_rondas: number };
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// La demo (DemoPortada) va con React.lazy: prerender espera a que se resuelva, como el export estático del
// build; renderToStaticMarkup pintaría solo el fallback.
const html = await new Response((await prerender(<Frame brand={APP_NAME} nav={NAV}><Home /></Frame>)).prelude).text();

describe('portada', () => {

  /** Texto visible: sin etiquetas y con los espacios juntos. */
  const texto = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');

  it('se pinta dentro del marco con el titular como h1 y la promesa del producto', () => {
    expect(html).toMatch(new RegExp(`<h1[^>]*>(?:(?!</h1>).)*${escapeRe(TITULAR)}`, 's'));
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toMatch(/<main[\s>]|role="main"/);
    expect(html).toContain(PROMESA);
    expect(html).toContain('cómo llegar sin coche');
    expect(html).not.toMatch(/Plantilla lista|Todavía no hay nada aquí/);
  });

  it('dice «Gratis · sin cuenta · en tu ordenador» en el hero', () => {
    expect(texto).toContain('Gratis · sin cuenta · en tu ordenador');
    expect(html.indexOf('Gratis · sin cuenta')).toBeLessThan(html.indexOf('La mesa de ejemplo'));
  });

  it('trae la demo en directo después del hero: región viva y «Ver otra vez»', () => {
    expect(html).toMatch(/<h2[^>]*>(?:(?!<\/h2>).)*La mesa de ejemplo/s);
    expect(html).toMatch(/role="log"/);
    expect(html).toMatch(/aria-live="polite"/);
    expect(texto).toContain('Ver otra vez');
    expect(html.indexOf('Crear una quedada')).toBeLessThan(html.indexOf('role="log"'));
  });

  it('las tres garantías con sus cifras, sacadas de la demo grabada y del PRD', () => {
    expect(DEMO.max_rondas).toBe(6);
    for (const g of ['0 planes fuera de tus líneas rojas', `≤ ${DEMO.max_rondas} rondas, < 30 s`, '0 € y 0 cuentas']) expect(texto).toContain(g);
    const src = readFileSync(join(process.cwd(), 'src/app/page.tsx'), 'utf8');
    expect(src).toMatch(/max_rondas/);
    expect(src).not.toMatch(/≤ 6/);
  });

  it('las cifras de garantías van en mono, con tamaño sobre un token', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/portada.css'), 'utf8');
    expect(css).toMatch(/\.sf-portada__cifra\s*\{[^}]*font-family:\s*var\(--font-family-code\)/);
    expect(css).toMatch(/\.sf-portada__cifra\s*\{[^}]*font-size:\s*calc\(var\(--font-size-2xl\)\s*\*\s*1\.43\)/);
  });

  it('los cuatro personajes, en un carrusel con scroll-snap', () => {
    const carrusel = /<ul[^>]*class="[^"]*sf-portada__carrusel[^"]*"[^>]*>([\s\S]*?)<\/ul>/.exec(html);
    expect(carrusel, 'lista .sf-portada__carrusel').not.toBeNull();
    expect(carrusel![0]).toMatch(/aria-label="[^"]+"/);
    expect(carrusel![1]!.match(/<li[\s>]/g)).toHaveLength(4);
    for (const n of ['Lucía', 'Marcos', 'Ana', 'Dani']) expect(carrusel![1]).toContain(n);
    const css = readFileSync(join(process.cwd(), 'src/app/portada.css'), 'utf8');
    expect(css).toMatch(/scroll-snap-type:\s*inline mandatory/);
  });

  it('la franja de cada personaje sale de su token, sin color en línea', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/page.tsx'), 'utf8');
    expect(src).not.toMatch(/fill=\{/);
    const css = readFileSync(join(process.cwd(), 'src/app/portada.css'), 'utf8');
    for (const id of ['lucia', 'marcos', 'dani', 'ana']) {
      expect(html).toMatch(new RegExp(`class="[^"]*sf-portada__franja--${id}[^"]*"`));
      expect(css).toMatch(new RegExp(`\\.sf-portada__franja--${id}\\s*\\{[^}]*var\\(--color-agente-${id}\\)`));
    }
  });

  it('los tres pasos, en orden', () => {
    const pasos = /<ol[^>]*class="[^"]*sf-portada__pasos[^"]*"[^>]*>([\s\S]*?)<\/ol>/.exec(html);
    expect(pasos, 'lista .sf-portada__pasos').not.toBeNull();
    expect(pasos![1]!.match(/<li[\s>]/g)).toHaveLength(3);
  });

  it('un <details> por pregunta del FAQ, cada uno con su <summary>', () => {
    const preguntas = ['¿Hay que crear una cuenta?', '¿Y si mi agente acepta algo que no quiero?', '¿Qué pasa si no se ponen de acuerdo?', '¿Ven los demás mis líneas rojas?'];
    expect(html.match(/<details[\s>]/g)).toHaveLength(preguntas.length);
    for (const p of preguntas) expect(html).toMatch(new RegExp(`<details[^>]*><summary[^>]*>${escapeRe(p)}</summary>`));
  });

  it('cierra con la nota para desarrolladores en mono: la agent card y el repo MIT', () => {
    const i = html.indexOf('Para desarrolladores');
    expect(i).toBeGreaterThan(html.lastIndexOf('<details'));
    const nota = html.slice(i);
    expect(nota).toMatch(/<code[^>]*>\/agents\/lucia\/\.well-known\/agent-card\.json<\/code>/);
    expect(nota).toContain('MIT');
  });

  it('no lleva enlaces a endpoints JSON', () => {
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    for (const href of hrefs) expect(href).not.toMatch(/^\/(health|api)(\/|$|\?|#)/);
  });

  it('tiene una navegación con nombre y los enlaces de NAV', () => {
    expect(html).toMatch(/<nav[^>]*aria-label="[^"]+"/);
    for (const item of NAV) expect(html).toContain(`href="${item.href}"`);
  });

  it('trae un botón de menú móvil cerrado que controla la lista de enlaces', () => {
    const button = /<button\b[^>]*aria-expanded="false"[^>]*>/.exec(html)?.[0] ?? '';
    expect(button, 'botón con aria-expanded="false"').not.toBe('');
    const controls = /aria-controls="([^"]+)"/.exec(button)?.[1];
    expect(controls, 'aria-controls en el botón de menú').toBeDefined();
    expect(html).toContain(`id="${controls}"`);
  });

  it('el HTML de servidor no marca la isla como hidratada (sin data-js)', () => {
    expect(html).not.toContain('data-js');
  });

  it('sin JS, ninguna regla de globals.css oculta la lista y el botón no se muestra', () => {
    // Lo de @media (scripting: enabled) solo aplica con JS (reserva de la cabecera móvil antes de hidratar).
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/@media\s*\(scripting:\s*enabled\)\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
    const blocks = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selectors: m[1].trim().split(',').map((s) => s.trim()), body: m[2] }));
    const hides = (body: string) => /(^|;|\s)display\s*:\s*none\b/.test(body);
    const listHiders = blocks.filter((b) => hides(b.body)).flatMap((b) => b.selectors).filter((s) => s.includes('.sf-nav__list'));
    for (const s of listHiders) expect(s, s).toContain('[data-js]');
    // La primera regla de .sf-nav__toggle es la de nivel superior (la del container query va después).
    const toggleDefault = blocks.find((b) => b.selectors.includes('.sf-nav__toggle'));
    expect(toggleDefault, 'regla .sf-nav__toggle').toBeDefined();
    expect(hides(toggleDefault?.body ?? ''), '.sf-nav__toggle sin [data-js] lleva display: none').toBe(true);
  });

  it('trae «Quedada rápida» y «Crear una quedada», en ese orden', () => {
    expect(html).toMatch(/<button[^>]*>Quedada rápida<\/button>/);
    expect(html).toMatch(/<a[^>]*href="\/nueva\/"[^>]*>Crear una quedada<\/a>/);
    expect(html.indexOf('Quedada rápida')).toBeLessThan(html.indexOf('Crear una quedada'));
  });

  it('page.tsx es de servidor y solo importa las islas, de su ruta y sin barrels', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/page.tsx'), 'utf8');
    expect(src.trimStart()).not.toMatch(/^['"]use client['"]/);
    expect(src).toContain("from './BotonesPortada'");
    expect(src).toContain("from '../ui/DemoPortada'");
    expect(src).not.toMatch(/NavDiferido|AstryxMarco/);
    expect(src).not.toMatch(/from\s+['"]@astryxdesign\/core['"]/);
    expect(src).toContain("import './portada.css'");
  });

  it('portada.css usa solo tokens: sin colores ni píxeles sueltos', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/portada.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/\b\d+px\b/);
    expect(css).not.toMatch(/rgba?\(/);
  });

  it('no lleva estilos sueltos', () => {
    expect(html).not.toContain('<style');
    expect(html).not.toContain('style="');
  });
});

describe('404', () => {
  it('explica el error y lleva a la portada', () => {
    const html = renderToStaticMarkup(<NotFound />);
    expect(html).toMatch(/<h1[^>]*>(?:(?!<\/h1>).)*No encontramos esta página/s);
    expect(html).toContain('href="/"');
  });
});

describe('layout', () => {
  it('importa solo globals.css', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/layout.tsx'), 'utf8');
    expect(src).toContain("import './globals.css'");
    expect(src).not.toMatch(/theme\.css|base\.css/);
  });
});
