import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { prerender } from 'react-dom/static';
import { describe, expect, it } from 'vitest';
import type { DemoGrabada } from '../lib/replay';
import { DemoPortada } from './DemoPortada';
import { cargarLogica } from './DemoViva';

// vitest corre desde web/. Las composiciones van con React.lazy: prerender espera a que se resuelvan.
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const html = async (el: ReactElement) => new Response((await prerender(el)).prelude).text();
const DEMO = JSON.parse(read('../content/demo/ejemplo.json')) as DemoGrabada;

describe('DemoPortada', () => {
  it('en carga: línea de rondas en gris, tres burbujas esqueleto y la región viva', async () => {
    const h = await html(<DemoPortada />);
    expect(h).toContain('sf-linea-rondas');
    expect(h).not.toContain('sf-estacion--hecha');
    expect(h.match(/sf-burbuja--esqueleto/g)).toHaveLength(3);
    expect(h).toContain('sf-demo__carga');
    expect(h).toMatch(/role="log"[^>]*aria-live="polite"|aria-live="polite"[^>]*role="log"/);
    expect(h).toMatch(/<button[^>]*>(?:(?!<\/button>).)*Ver otra vez/s);
    expect(h).not.toContain('style=');
  });

  it('con velocidad 0 llega al billete del plan final y ofrece «Ver otra vez»', async () => {
    const logica = await cargarLogica();
    const h = await html(<DemoPortada velocidad={0} inicial={{ demo: DEMO, logica }} />);
    expect(h).toMatch(/ACUERDO|ELEGIDO POR VOTACIÓN/);
    const plan = DEMO.eventos.find((e) => e.tipo === 'plan_final')!.payload as { nombre: string };
    expect(h).toContain(plan.nombre);
    expect(h).toMatch(/<button[^>]*>(?:(?!<\/button>).)*Ver otra vez/s);
    expect(h).not.toMatch(/<button[^>]*aria-disabled="true"[^>]*>(?:(?!<\/button>).)*Ver otra vez/s);
    // Las burbujas de los cuatro personajes, con su nombre.
    for (const n of ['Lucía', 'Marcos', 'Dani', 'Ana']) expect(h).toContain(n);
    // El billete va dentro de la región viva.
    const log = h.slice(h.indexOf('role="log"'));
    expect(log).toContain(plan.nombre);
    // Ni propuestas plegadas (paradas de Tab de más) ni esqueletos.
    expect(h).not.toContain('Ver su propuesta');
    expect(h).not.toContain('sf-burbuja--esqueleto');
  });

  it('si el JSON no carga, enseña el billete final estático de la demo', async () => {
    const logica = await cargarLogica();
    const h = await html(<DemoPortada inicial={{ demo: null, logica }} />);
    expect(h).toContain(logica[1].PLAN_RESPALDO.nombre);
    expect(h).toMatch(/ACUERDO|ELEGIDO POR VOTACIÓN/);
    expect(h).not.toContain('sf-burbuja--esqueleto');
  });

  it('la isla solo es la frontera: enlaza los estilos y carga DemoViva con React.lazy', () => {
    const src = read('src/ui/DemoPortada.tsx');
    expect(src.trimStart()).toMatch(/^['"]use client['"]/);
    expect(src).toContain("import './demoportada.css'");
    expect(src).toMatch(/lazy\(\(\) => import\('\.\/DemoViva'\)/);
    // Solo tipos de DemoViva en estático: si no, su código entraría en el JS de la portada.
    expect(src).not.toMatch(/^import\s+\{[^}]*\}\s+from\s+['"]\.\/DemoViva['"]/m);
  });

  it('DemoViva carga el JSON de la demo con import() y cada componente de su ruta', () => {
    const src = read('src/ui/DemoViva.tsx');
    expect(src.trimStart()).toMatch(/^['"]use client['"]/);
    expect(src).toMatch(/import\(\s*['"][./]+content\/demo\/ejemplo\.json['"]\s*\)/);
    expect(src).not.toMatch(/^import[^;]*from\s+['"][^'"]*ejemplo\.json['"]/m);
    expect(src).not.toMatch(/from\s+['"]@astryxdesign\/core['"]/);
    for (const m of ['./Hilo', './Marcador', './Billete']) expect(src).toContain(`import('${m}')`);
  });

  it('demoportada.css usa solo tokens y reserva el alto del hilo', () => {
    const css = read('src/ui/demoportada.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/\b\d+px\b/);
    expect(css).toMatch(/\.sf-demo__hilo\s*\{[^}]*block-size:/);
    // La franja de color de Lucía, Marcos y Dani en las tres burbujas esqueleto, por orden.
    ['lucia', 'marcos', 'dani'].forEach((a, i) =>
      expect(css).toMatch(new RegExp(`\\.sf-burbuja--esqueleto:nth-of-type\\(${i + 1}\\)\\s*\\{[^}]*--color-agente-${a}`)),
    );
  });
});
