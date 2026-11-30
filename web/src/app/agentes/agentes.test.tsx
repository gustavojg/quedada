import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, type ReactElement, type ReactNode } from 'react';
import { prerender } from 'react-dom/static';
import { describe, expect, it } from 'vitest';
import { APP_NAME, NAV } from '../../config';
import type { AgenteResumen } from '../../lib/api';
import { Frame } from '../../ui/Frame';
import { TarjetaPersona } from '../../ui/TarjetaPersona';

// vitest corre desde web/.
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const html = async (el: ReactNode) => new Response((await prerender(el as ReactElement)).prelude).text();
const PAGINAS = { '': () => import('./page'), 'nuevo/': () => import('./nuevo/page'), 'editar/': () => import('./editar/page') };
const bajoFrame = async (ruta: keyof typeof PAGINAS) => {
  const { default: Page } = (await PAGINAS[ruta]()) as { default: () => ReactElement };
  return html(createElement(Frame, { brand: APP_NAME, nav: NAV, children: createElement(Page) }));
};

const lucia: AgenteResumen = {
  id: 'lucia',
  nombre: 'Lucía',
  avatar: 'lucia',
  color: '#A86F00',
  tono: 'entusiasta',
  origen: 'ejemplo',
  resumen: 'Hasta 30 € · cultura, comida, naturaleza · sin coche',
};
const pepa: AgenteResumen = { ...lucia, id: 'ag_AbC-1', nombre: 'Pepa', avatar: 'propio', color: '#123456', origen: 'propio' };
const tarjeta = (a: AgenteResumen) => html(<TarjetaPersona agente={a} avatar={<span>avatar</span>} onRestaurar={() => {}} onBorrar={() => {}} />);
const botones = (h: string) => [...h.matchAll(/<(button|a)[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2]!.replace(/<[^>]+>/g, ''));

describe('TarjetaPersona', () => {
  it('de ejemplo: «Ejemplo», «Editar» y «Restaurar», y «Borrar» no existe', async () => {
    const h = await tarjeta(lucia);
    expect(h).toContain('Ejemplo');
    expect(h).not.toContain('Tuyo');
    expect(h).toContain('Lucía');
    expect(h).toContain('La entusiasta');
    expect(h).toContain(lucia.resumen);
    expect(h).toMatch(/<a[^>]*href="\/agentes\/lucia\/"[^>]*>[\s\S]*?Editar/);
    expect(botones(h).some((b) => b.startsWith('Restaurar'))).toBe(true);
    expect(h).not.toContain('Borrar');
    expect(h).not.toContain('style=');
  });

  it('propio: «Tuyo», «Editar» y «Borrar», y «Restaurar» no existe', async () => {
    const h = await tarjeta(pepa);
    expect(h).toContain('Tuyo');
    expect(h).toMatch(/<a[^>]*href="\/agentes\/ag_AbC-1\/"[^>]*>[\s\S]*?Editar/);
    expect(botones(h).some((b) => b.startsWith('Borrar'))).toBe(true);
    expect(h).not.toContain('Restaurar');
    // El color del agente va en la franja (gráfico), nunca en el texto ni como estilo.
    expect(h).toMatch(/<svg[^>]*aria-hidden="true"[^>]*>[\s\S]*?fill="#123456"/);
    expect(h).not.toContain('style=');
  });
});

describe('página /agentes/', () => {
  it('es de servidor con título «Mis agentes · quedada»', async () => {
    expect(read('src/app/agentes/page.tsx')).not.toMatch(/^\s*['"]use client['"]/);
    const { metadata } = (await import('./page')) as { metadata: { title: string } };
    expect(metadata.title).toBe(`Mis agentes · ${APP_NAME}`);
  });

  it('se pinta bajo Frame con <h1> «Mis agentes», 4 esqueletos y «Crear agente» a /agentes/nuevo/', async () => {
    const h = await bajoFrame('');
    expect(h).toMatch(/<main[^>]*id="contenido"/);
    expect(h).toMatch(/<h1[^>]*>(?:(?!<\/h1>).)*Mis agentes/s);
    expect(h.match(/sf-persona--esqueleto/g)).toHaveLength(4);
    expect(h).toMatch(/aria-busy="true"/);
    expect(h).toMatch(/<a[^>]*href="\/agentes\/nuevo\/"[^>]*>Crear agente<\/a>/);
    expect(h).toContain('href="/agentes/"');
    expect(h).not.toContain('style=');
    expect(h).not.toContain('<style');
  });

  it('el diálogo de borrar es un <dialog> nativo con «Borrar» y «Cancelar»', async () => {
    const { DialogoBorrar } = await import('../../ui/TarjetaPersona');
    const h = await html(<DialogoBorrar nombre="Pepa" onCerrar={() => {}} />);
    expect(h).toMatch(/<dialog[^>]*aria-labelledby="([^"]+)"/);
    expect(h).toContain('¿Borrar a Pepa?');
    expect(h).toContain('Las quedadas pasadas no cambian.');
    expect(h).toMatch(/<form[^>]*method="dialog"/);
    expect(botones(h)).toEqual(['Cancelar', 'Borrar']);
    expect(h).not.toMatch(/role="dialog"|aria-modal/);
  });
});

describe('páginas /agentes/nuevo/ y /agentes/editar/', () => {
  it('/agentes/nuevo/ es de servidor y arranca con <h1> «Crear agente» y 5 tarjetas esqueleto', async () => {
    expect(read('src/app/agentes/nuevo/page.tsx')).not.toMatch(/^\s*['"]use client['"]/);
    const { metadata } = (await import('./nuevo/page')) as { metadata: { title: string } };
    expect(metadata.title).toBe(`Crear agente · ${APP_NAME}`);
    const h = await bajoFrame('nuevo/');
    expect(h).toMatch(/<main[^>]*id="contenido"/);
    expect(h).toMatch(/<h1[^>]*>(?:(?!<\/h1>).)*Crear agente/s);
    expect(h.match(/sf-plantilla--esqueleto/g)).toHaveLength(5);
    expect(h).toMatch(/aria-busy="true"/);
    expect(h).toContain('Continuar');
    expect(h).not.toContain('style=');
    expect(h).not.toContain('<style');
  });

  it('idDeRutaAgente lee el id de /agentes/<id>/', async () => {
    const { idDeRutaAgente } = await import('./editar/EditarAgenteIsla');
    expect(idDeRutaAgente('/agentes/ag_AbC-1/')).toBe('ag_AbC-1');
    expect(idDeRutaAgente('/agentes/ag_x')).toBe('ag_x');
    expect(idDeRutaAgente('/agentes/')).toBeNull();
    expect(idDeRutaAgente('/agentes/a/b/')).toBeNull();
    expect(idDeRutaAgente('/mesa/abc/')).toBeNull();
  });

  it('/agentes/editar/ es de servidor y se pinta bajo Frame en carga', async () => {
    expect(read('src/app/agentes/editar/page.tsx')).not.toMatch(/^\s*['"]use client['"]/);
    const { metadata } = (await import('./editar/page')) as { metadata: { title: string } };
    expect(metadata.title).toBe(`Editar agente · ${APP_NAME}`);
    const h = await bajoFrame('editar/');
    expect(h).toMatch(/<main[^>]*id="contenido"/);
    expect(h).toMatch(/<h1[^>]*>(?:(?!<\/h1>).)*Editar agente/s);
    expect(h).toMatch(/aria-busy="true"/);
    expect(h).not.toContain('style=');
  });
});
