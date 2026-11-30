import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { APP_NAME, NAV } from '../config';
import { Frame } from '../ui/Frame';
import NotFound from './not-found';
import Home from './page';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

describe('portada', () => {
  const html = renderToStaticMarkup(<Frame brand={APP_NAME} nav={NAV}><Home /></Frame>);

  it('se pinta dentro del marco con el nombre, el titular y la promesa del producto', () => {
    expect(html).toMatch(new RegExp(`<h1[^>]*>(?:(?!</h1>).)*${escapeRe(APP_NAME)}`, 's'));
    expect(html).toMatch(/<main[\s>]|role="main"/);
    expect(html).toMatch(/<h2[^>]*>(?:(?!<\/h2>).)*Vuestros agentes discuten el plan/s);
    expect(html).toContain('cómo llegar sin coche');
    expect(html).not.toMatch(/Plantilla lista|Todavía no hay nada aquí/);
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

  it('page.tsx es de servidor y solo importa la isla', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/page.tsx'), 'utf8');
    expect(src.trimStart()).not.toMatch(/^['"]use client['"]/);
    expect(src).toContain("from './BotonesPortada'");
    expect(src).not.toMatch(/NavDiferido|AstryxMarco/);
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
