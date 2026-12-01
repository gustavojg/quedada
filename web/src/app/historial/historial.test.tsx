import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, type ReactElement } from 'react';
import { prerender } from 'react-dom/static';
import { describe, expect, it, vi } from 'vitest';
import { APP_NAME, NAV } from '../../config';
import type { FilaHistorial } from '../../lib/api';
import { Frame } from '../../ui/Frame';
import { cargarHistorial, VistaHistorial } from './HistorialIsla';

// vitest corre desde web/.
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const html = async (el: ReactElement) => new Response((await prerender(el)).prelude).text();

const VACIO = 'Aquí guardaremos vuestras quedadas. La primera tarda menos que el grupo en decir «me da igual».';
const ERROR = 'No hemos podido cargar el historial.';

const participantes = [
  { agente_id: 'lucia', nombre: 'Lucía', avatar: 'lucia', color: '', orden: 0 },
  { agente_id: 'marcos', nombre: 'Marcos', avatar: 'marcos', color: '', orden: 1 },
  { agente_id: 'dani', nombre: 'Dani', avatar: 'dani', color: '', orden: 2 },
];
const filas: FilaHistorial[] = [
  {
    id: 'q-aprobada',
    sabado: '2026-11-28',
    estado: 'aprobada',
    motivo_cierre: 'acuerdo',
    rapida: true,
    creada_el: '2026-11-27T19:00:00.000Z',
    max_rondas: 6,
    rondas: 4,
    participantes,
    plan: { nombre: 'Matadero, Madrid Río y vermú', dia: 'sabado', fecha: '2026-11-28', hora_inicio: '13:00', coste_pp: 14, zona: 'Matadero', motivo: 'acuerdo' },
  },
  {
    id: 'q-pendiente',
    sabado: '2026-11-21',
    estado: 'esperando_aprobaciones',
    motivo_cierre: 'votacion',
    rapida: false,
    creada_el: '2026-11-20T19:00:00.000Z',
    max_rondas: 6,
    rondas: 6,
    participantes: participantes.slice(0, 2),
    plan: { nombre: 'Bolera en Plaza de España', dia: 'domingo', fecha: '2026-11-22', hora_inicio: '18:00', coste_pp: 9, zona: 'Centro', motivo: 'votacion' },
  },
  {
    id: 'q-sin',
    sabado: '2026-11-07',
    estado: 'sin_acuerdo',
    motivo_cierre: 'sin_plan',
    rapida: false,
    creada_el: '2026-11-06T19:00:00.000Z',
    max_rondas: 6,
    rondas: 6,
    participantes: participantes.slice(1),
    plan: null,
  },
  {
    id: 'q-cancelada',
    sabado: '2026-10-31',
    estado: 'cancelada',
    motivo_cierre: 'agente_no_responde',
    rapida: false,
    creada_el: '2026-10-30T19:00:00.000Z',
    max_rondas: 6,
    rondas: 0,
    participantes: [participantes[0]!, participantes[2]!],
    plan: null,
  },
];

describe('/historial/', () => {
  const pagina = async () => {
    const { default: Page } = (await import('./page')) as { default: () => ReactElement };
    return html(createElement(Frame, { brand: APP_NAME, nav: NAV, children: createElement(Page) }));
  };

  it('(a) la page es de servidor y se pinta bajo Frame sin style= ni <style', async () => {
    expect(read('src/app/historial/page.tsx')).not.toMatch(/^\s*['"]use client['"]/);
    const h = await pagina();
    expect(h).toMatch(/<main[^>]*id="contenido"/);
    expect(h).toContain('href="/historial/"');
    expect(h).not.toContain('style=');
    expect(h).not.toContain('<style');
  });

  it('(b) el HTML del build trae el <h1> «Historial» y tres filas esqueleto con su línea de rondas', async () => {
    const h = await pagina();
    expect(h).toMatch(/<h1[^>]*>(?:(?!<\/h1>).)*Historial/s);
    const esqueleto = /<ul[^>]*aria-busy="true"[^>]*>([\s\S]*?)<\/ul>/.exec(h)?.[1] ?? '';
    expect(esqueleto.match(/<li/g)).toHaveLength(3);
    expect(esqueleto.match(/sf-linea-rondas/g)).toHaveLength(3);
    expect(esqueleto).toContain('sf-esqueleto');
    // La línea de las filas esqueleto va en gris: ninguna estación hecha ni actual.
    expect(esqueleto).not.toMatch(/sf-estacion--(hecha|actual)/);
  });
});

describe('VistaHistorial', () => {
  it('(c) una fila por quedada con fecha, participantes, plan, estado en texto e icono y enlace a su transcripción', async () => {
    const listar = vi.fn(async () => filas);
    const carga = await cargarHistorial(listar);
    expect(listar).toHaveBeenCalledOnce();
    expect(carga.tipo).toBe('lista');
    const h = await html(<VistaHistorial carga={carga} onReintentar={() => {}} />);
    expect(h).toContain('4 quedadas en esta instalación, de la más reciente a la más antigua.');

    // Escritorio: tabla semántica (caption, th de columna), una fila por quedada en el cuerpo.
    const tabla = /<table[\s\S]*?<\/table>/.exec(h)?.[0] ?? '';
    expect(tabla).toMatch(/<caption[^>]*>/);
    expect(tabla.match(/<th[^>]*scope="col"/g)).toHaveLength(4);
    const cuerpo = /<tbody[\s\S]*?<\/tbody>/.exec(tabla)?.[0] ?? '';
    expect(cuerpo.match(/<tr/g)).toHaveLength(4);
    // Móvil: tarjetas en lista, una por quedada.
    const tarjetas = /<ul[^>]*sf-historial__tarjetas[^>]*>([\s\S]*?)<\/ul>/.exec(h)?.[1] ?? '';
    expect(tarjetas.match(/<article/g)).toHaveLength(4);

    for (const vista of [cuerpo, tarjetas]) {
      for (const f of filas) expect(vista).toMatch(new RegExp(`<a[^>]*href="/historial/${f.id}/"`));
      expect(vista).toMatch(/<time[^>]*datetime="2026-11-28"/i);
      expect(vista).toContain('Sáb 28 nov');
      expect(vista).toContain('Dom 22 nov');
      expect(vista).toContain('Lucía, Marcos y Dani');
      expect(vista).toContain('Lucía y Marcos');
      expect(vista).toContain('Matadero, Madrid Río y vermú');
      expect(vista).toContain('Sin plan');
      expect(vista).toContain('Cancelada');
      expect(vista).toContain('Aprobada');
      expect(vista).toContain('Pendiente');
      expect(vista).toContain('Sin acuerdo');
      expect(vista).toContain('sf-avatar');
      expect(vista).toContain('sf-linea-rondas');
      expect(vista).toContain('Ronda 4 de 6: acuerdo');
      // Cada estado lleva su icono, decorativo, junto al texto.
      expect(vista.match(/<svg[^>]*sf-historial__icono[^>]*aria-hidden="true"/g)?.length).toBe(4);
    }
    // Un solo enlace por fila en cada vista: Tab recorre las filas.
    expect(cuerpo.match(/<a /g)).toHaveLength(4);
    expect(tarjetas.match(/<a /g)).toHaveLength(4);
  });

  it('(d) lista vacía: el texto literal y «Quedada rápida»', async () => {
    const carga = await cargarHistorial(async () => []);
    const h = await html(<VistaHistorial carga={carga} onReintentar={() => {}} />);
    expect(h).toContain(VACIO);
    expect(h).toMatch(/<button[^>]*>Quedada rápida<\/button>/);
    expect(h).toContain('sf-historial__silla');
    expect(h).not.toContain('<table');
  });

  it('la ilustración del vacío: sillas separadas del tablero y ningún círculo recortado', async () => {
    const h = await html(<VistaHistorial carga={await cargarHistorial(async () => [])} onReintentar={() => {}} />);
    const svg = /<svg[^>]*sf-historial__ilustracion[\s\S]*?<\/svg>/.exec(h)![0];
    const [vx, vy, vw, vh] = /viewBox="([^"]+)"/.exec(svg)![1]!.split(/\s+/).map(Number) as [number, number, number, number];
    const circulos = [...svg.matchAll(/<circle class="([^"]+)" cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)].map((m) => ({
      clase: m[1]!,
      x: Number(m[2]),
      y: Number(m[3]),
      r: Number(m[4]),
    }));
    const tablero = circulos.filter((c) => c.clase === 'sf-historial__tablero');
    const sillas = circulos.filter((c) => c.clase === 'sf-historial__silla');
    expect(tablero).toHaveLength(1);
    expect(sillas).toHaveLength(3);
    const t = tablero[0]!;
    for (const s of sillas) expect(Math.hypot(s.x - t.x, s.y - t.y)).toBeGreaterThan(s.r + t.r);
    // El trazo (2) cabe dentro del viewBox.
    for (const c of circulos) {
      expect(c.x - c.r - 1).toBeGreaterThanOrEqual(vx);
      expect(c.y - c.r - 1).toBeGreaterThanOrEqual(vy);
      expect(c.x + c.r + 1).toBeLessThanOrEqual(vx + vw);
      expect(c.y + c.r + 1).toBeLessThanOrEqual(vy + vh);
    }
  });

  it('(e) si listarQuedadas falla: el aviso y «Reintentar», que vuelve a pedir', async () => {
    const listar = vi.fn(async (): Promise<FilaHistorial[]> => {
      throw new Error('HTTP 500');
    });
    const carga = await cargarHistorial(listar);
    expect(carga).toEqual({ tipo: 'error' });
    const onReintentar = vi.fn();
    const h = await html(<VistaHistorial carga={carga} onReintentar={onReintentar} />);
    expect(h).toMatch(/role="alert"/);
    expect(h).toContain(ERROR);
    expect(h).toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*Reintentar<\/button>/);
    // Reintentar es volver a cargar: la isla vuelve a llamar a cargarHistorial, que pide otra vez.
    listar.mockResolvedValueOnce(filas);
    expect((await cargarHistorial(listar)).tipo).toBe('lista');
    expect(listar).toHaveBeenCalledTimes(2);
  });

  it('(f) los estados y los avisos llevan texto, no solo color', async () => {
    const lista = await html(<VistaHistorial carga={await cargarHistorial(async () => filas)} onReintentar={() => {}} />);
    for (const m of lista.matchAll(/<span[^>]*sf-historial__estado[^>]*>([\s\S]*?)<\/span>/g)) {
      expect(m[1]!.replace(/<[^>]+>/g, '').trim()).toMatch(/^(Aprobada|Pendiente|Sin acuerdo|Cancelada)$/);
    }
    expect(lista).toMatch(/sf-historial__estado--ok/);
    const error = await html(<VistaHistorial carga={{ tipo: 'error' }} onReintentar={() => {}} />);
    expect(error.replace(/<[^>]+>/g, ' ')).toContain(ERROR);
  });

  it('vacío y error van en una superficie con borde, centrados como en el mockup', async () => {
    const css = read('src/app/historial/historial.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const regla = /\.sf-historial__caja\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(regla).toMatch(/background:\s*var\(--color-background-surface\)/);
    expect(regla).toMatch(/border:\s*var\(--border-width\) solid var\(--color-border\)/);
    expect(regla).toMatch(/border-radius:\s*var\(--radius-element\)/);
    expect(regla).toMatch(/padding:\s*var\(--spacing-/);
    expect(regla).toMatch(/justify-items:\s*center/);
    expect(regla).toMatch(/text-align:\s*center/);
    // .sf-boton lleva justify-self: start en globals.css: sin display: grid y esta regla, el botón queda a la izquierda.
    expect(regla).toMatch(/display:\s*grid/);
    const boton = /\.sf-historial__caja\s+\.sf-boton\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(boton).toMatch(/justify-self:\s*center/);
    const vacio = await html(<VistaHistorial carga={await cargarHistorial(async () => [])} onReintentar={() => {}} />);
    expect(vacio).toMatch(/class="[^"]*sf-historial__vacio[^"]*sf-historial__caja|class="[^"]*sf-historial__caja[^"]*sf-historial__vacio/);
    const error = await html(<VistaHistorial carga={{ tipo: 'error' }} onReintentar={() => {}} />);
    expect(error).toMatch(/<div[^>]*class="[^"]*sf-historial__caja[^"]*"[^>]*role="alert"|<div[^>]*role="alert"[^>]*class="[^"]*sf-historial__caja/);
  });

  it('historial.css solo usa tokens', () => {
    const css = read('src/app/historial/historial.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/\d+px/);
    expect(css).toMatch(/var\(--color-/);
  });

  it('la isla no importa la Table de Astryx (su CSS iría a todas las rutas) ni usa barrel', () => {
    // La purga de astryx.css es global (web/postcss-astryx-purga.cjs): importar Table sumaba ~100 KB de CSS a
    // cada ruta y superaba perf-budget.json. La tabla es nativa, con tokens (guía responsive-table).
    const src = read('src/app/historial/HistorialIsla.tsx');
    expect(src).not.toMatch(/@astryxdesign\/core\/Table/);
    expect(src).not.toMatch(/from\s+['"]@astryxdesign\/core['"]/);
    expect(src).not.toMatch(/style=\{/);
  });
});
