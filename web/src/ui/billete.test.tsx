import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PlanFinal } from '../lib/mesa-estado';
import { SinPlan, TarjetaPlanFinal } from './Billete';

const base: PlanFinal = {
  plan_id: 'matadero',
  dia: 'sabado',
  fecha: '2026-11-28',
  hora_inicio: '13:00',
  duracion_min: 270,
  coste_pp: 14,
  zona: 'Arganzuela',
  nombre: 'Matadero Madrid',
  como_llegar: 'Metro L3 hasta Legazpi y 5 minutos andando',
  en_casa: false,
  plan_tipo: false,
  revisado_el: '2026-11-20',
  motivo: 'acuerdo',
  propuesta_id: 'p3',
};

describe('TarjetaPlanFinal', () => {
  it('oficial: enlace a url_oficial con rel noopener noreferrer', () => {
    const h = renderToStaticMarkup(<TarjetaPlanFinal plan={{ ...base, url_oficial: 'https://www.mataderomadrid.org' }} ronda={4} />);
    expect(h).toMatch(/<a[^>]*href="https:\/\/www\.mataderomadrid\.org"[^>]*>/);
    expect(h).toMatch(/<a[^>]*rel="noopener noreferrer"/);
    expect(h).toContain('Matadero Madrid');
  });

  it('lleva qué, cuándo, dónde, cuánto y cómo llegar, con borde troquelado', () => {
    const h = renderToStaticMarkup(<TarjetaPlanFinal plan={base} ronda={4} />);
    for (const r of ['QUÉ', 'CUÁNDO', 'DÓNDE', 'CUÁNTO', 'CÓMO LLEGAR']) expect(h.toUpperCase()).toContain(r);
    expect(h).toContain('sf-billete__troquel');
    expect(h).toContain('Sábado 28 de noviembre de 2026, de 13:00 a 17:30');
    expect(h).toContain('Arganzuela');
    expect(h).toContain('Metro L3 hasta Legazpi y 5 minutos andando');
  });

  it('el coste es orientativo y dice cuándo se revisó', () => {
    const h = renderToStaticMarkup(<TarjetaPlanFinal plan={base} ronda={4} />);
    expect(h).toContain('14 € por persona');
    expect(h).toContain('orientativo');
    expect(h).toContain('20 de noviembre de 2026');
  });

  it('plan tipo: la búsqueda sugerida sin enlace inventado', () => {
    const h = renderToStaticMarkup(<TarjetaPlanFinal plan={{ ...base, plan_tipo: true, busqueda_sugerida: 'vermú sentados en Lavapiés' }} ronda={2} />);
    expect(h).toContain('vermú sentados en Lavapiés');
    expect(h).not.toMatch(/<a[\s>]/);
    expect(h).not.toContain('href=');
  });

  it('en casa: lo dice y no inventa dirección ni enlace', () => {
    const h = renderToStaticMarkup(<TarjetaPlanFinal plan={{ ...base, en_casa: true, nombre: 'Juegos de mesa', coste_pp: 0 }} ronda={2} />);
    expect(h).toContain('En casa');
    expect(h).toContain('Gratis');
    expect(h).not.toMatch(/<a[\s>]/);
  });

  it('acuerdo: sello «ACUERDO»', () => {
    const h = renderToStaticMarkup(<TarjetaPlanFinal plan={base} ronda={4} />);
    expect(h).toMatch(/class="[^"]*sf-billete__sello[^"]*"[^>]*>ACUERDO</);
    expect(h).toContain('Llegada en la ronda 4');
    expect(h).not.toContain('VOTACIÓN');
  });

  it('votación: sello «ELEGIDO POR VOTACIÓN» y la explicación', () => {
    const h = renderToStaticMarkup(
      <TarjetaPlanFinal plan={{ ...base, motivo: 'votacion', etiqueta: 'Elegido por votación', explicacion: 'Gana la de mejor nota mínima: 6/10.' }} ronda={6} />,
    );
    expect(h).toContain('ELEGIDO POR VOTACIÓN');
    expect(h).toContain('Gana la de mejor nota mínima: 6/10.');
    expect(h).not.toMatch(/>ACUERDO</);
  });

  it('es un article con su título, sin botones (llegan con aprobar-y-cerrar)', () => {
    const h = renderToStaticMarkup(<TarjetaPlanFinal plan={base} ronda={4} />);
    expect(h).toMatch(/^<article[^>]*aria-labelledby="([^"]+)"/);
    expect(h).toMatch(/<h2[^>]*>(?:(?!<\/h2>).)*Matadero Madrid/s);
    expect(h).not.toContain('<button');
  });
});

describe('SinPlan', () => {
  it('billete roto con el texto y los choques listados', () => {
    const h = renderToStaticMarkup(
      <SinPlan
        info={{
          texto: 'No hay ningún plan que cumpla las líneas rojas de todos',
          resumen: 'Ana: coste máximo 0 € · Dani: solo exterior',
          choques: [
            { a: 'Ana', b: 'Dani' },
            { a: 'Ana', b: 'Lucía' },
          ],
        }}
      />,
    );
    expect(h).toContain('No hay ningún plan que cumpla las líneas rojas de todos');
    expect(h).toContain('sf-billete--roto');
    expect(h.match(/<li[^>]*>/g)).toHaveLength(2);
    expect(h).toMatch(/Ana[\s\S]*Dani/);
    expect(h).toContain('Ana: coste máximo 0 €');
    // «Mis agentes» aún no existe (corte «Mi propio agente»): nada de enlaces rotos.
    expect(h).not.toContain('href=');
  });
});

describe('Billete.tsx', () => {
  it('sin style= ni colores hex', () => {
    const src = readFileSync(join(process.cwd(), 'src/ui/Billete.tsx'), 'utf8');
    expect(src).not.toMatch(/style=/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
