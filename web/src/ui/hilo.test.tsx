import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PropuestaMesa } from '../lib/mesa-estado';
import { AvatarPersona, BurbujaAgente, EsqueletoHilo, Pensando, RotuloModerador } from './Hilo';
import { ContadorRondas, LineaRondas, Marcador } from './Marcador';

const html = (n: ReactElement) => renderToStaticMarkup(n);
const opcion = { plan_id: 'museo-del-prado', dia: 'sabado' as const, hora_inicio: '11:00', duracion_min: 180, coste_pp: 15, zona: 'Centro' };

describe('AvatarPersona', () => {
  it('es un SVG con un rasgo distinto por agente aunque compartan color', () => {
    const svgs = ['lucia', 'marcos', 'ana', 'dani'].map((a) => html(<AvatarPersona avatar={a} />));
    for (const s of svgs) expect(s).toMatch(/^<svg[^>]*aria-hidden="true"/);
    // Sin el color, la forma ya distingue: cuatro SVG distintos.
    const formas = svgs.map((s) => s.replace(/class="[^"]*"/g, ''));
    expect(new Set(formas).size).toBe(4);
  });

  it('lleva la franja de color del agente como refuerzo, por clase', () => {
    expect(html(<AvatarPersona avatar="lucia" />)).toContain('sf-agente--lucia');
    // Un agente propio sin color de ejemplo sigue teniendo forma y franja neutra.
    const otro = html(<AvatarPersona avatar="pepa" />);
    expect(otro).toMatch(/^<svg/);
    expect(otro).toContain('sf-agente--otro');
  });
});

describe('BurbujaAgente', () => {
  const b = html(
    <BurbujaAgente
      nombre="Lucía"
      avatar="lucia"
      voz="¡El Prado, que es gratis por la tarde!"
      hora="10:02"
      propuesta={{ id: 'p1', opcion }}
      notas={[
        { nombre: 'Marcos', nota: 6 },
        { nombre: 'Dani', nota: { veto: 'horario' } },
      ]}
    />,
  );

  it('es un article con avatar, nombre, hora y voz', () => {
    expect(b).toMatch(/^<article[^>]*class="[^"]*sf-burbuja/);
    expect(b).toContain('Lucía');
    expect(b).toContain('¡El Prado, que es gratis por la tarde!');
    expect(b).toContain('<time');
    expect(b).toContain('<svg');
  });

  it('la propuesta va plegada en <details> con qué, cuándo, dónde, cuánto y puntuaciones', () => {
    const details = /<details[\s\S]*<\/details>/.exec(b)?.[0] ?? '';
    expect(details).toContain('<summary');
    for (const r of ['QUÉ', 'CUÁNDO', 'DÓNDE', 'CUÁNTO']) expect(details.toUpperCase()).toContain(r);
    expect(details).toContain('Museo del prado');
    expect(details).toContain('Sábado, 11:00 a 14:00');
    expect(details).toContain('Centro');
    expect(details).toContain('15 € por persona');
    expect(details).toMatch(/Marcos[\s\S]*6/);
    expect(details).toMatch(/<s>Veto<\/s>/);
  });

  it('sin propuesta, no hay details', () => {
    expect(html(<BurbujaAgente nombre="Marcos" avatar="marcos" voz="Me vale." />)).not.toContain('<details');
  });

  it('coste 0: «Gratis»', () => {
    expect(html(<BurbujaAgente nombre="Marcos" avatar="marcos" voz="x" propuesta={{ id: 'p2', opcion: { ...opcion, coste_pp: 0 } }} />)).toContain('Gratis');
  });
});

describe('RotuloModerador', () => {
  it('no es una burbuja: otra clase y no es <article>', () => {
    const r = html(<RotuloModerador texto="Ronda 1. Cada uno trae su propuesta." variante="ronda" />);
    expect(r).not.toContain('<article');
    expect(r).not.toContain('sf-burbuja');
    expect(r).toContain('sf-rotulo');
    expect(r).toContain('Ronda 1. Cada uno trae su propuesta.');
  });

  it.each(['ronda', 'acuerdo', 'votacion', 'aviso'] as const)('variante %s', (v) => {
    expect(html(<RotuloModerador texto="x" variante={v} />)).toContain(`sf-rotulo--${v}`);
  });

  it('el aviso lleva icono además del color', () => {
    expect(html(<RotuloModerador texto="Marcos no responde" variante="aviso" />)).toMatch(/<svg/);
  });
});

describe('estados de carga', () => {
  it('esqueleto: «Preparando la mesa…» y tres burbujas esqueleto', () => {
    const e = html(<EsqueletoHilo />);
    expect(e).toContain('Preparando la mesa…');
    expect(e.match(/sf-burbuja--esqueleto/g)).toHaveLength(3);
  });

  it('«Lucía está pensando…»', () => {
    expect(html(<Pensando nombre="Lucía" avatar="lucia" />)).toContain('Lucía está pensando…');
  });
});

describe('Marcador', () => {
  const propuestas: PropuestaMesa[] = [
    { id: 'p1', autores: ['lucia'], opcion, puntuaciones: { marcos: 7, dani: 8 }, viva: true },
    { id: 'p2', autores: ['marcos'], opcion: { ...opcion, plan_id: 'juegos-en-casa' }, puntuaciones: { lucia: 4, dani: { veto: 'horario', motivo: 'madrugar' } }, viva: false },
    { id: 'p3', autores: ['dani'], opcion: { ...opcion, plan_id: 'descartada' }, puntuaciones: {}, viva: false },
  ];
  const participantes = [
    { agente_id: 'lucia', nombre: 'Lucía' },
    { agente_id: 'marcos', nombre: 'Marcos' },
    { agente_id: 'dani', nombre: 'Dani' },
  ];
  const m = html(<Marcador ronda={2} maxRondas={6} participantes={participantes} propuestas={propuestas} />);

  it('dice «Ronda 2 de 6» y pinta las cifras de cada agente', () => {
    expect(m).toContain('Ronda 2 de 6');
    expect(m).toContain('<table');
    for (const n of ['Lucía', 'Marcos', 'Dani']) expect(m).toContain(`<th scope="col">${n}</th>`);
    expect(m).toMatch(/<td[^>]*>7<\/td>/);
    expect(m).toMatch(/<td[^>]*>8<\/td>/);
    expect(m).toMatch(/<td[^>]*>4<\/td>/);
  });

  it('el veto va tachado con su motivo; la descartada sin veto no sale', () => {
    expect(m).toMatch(/<s>Veto<\/s>[\s\S]*madrugar/);
    expect(m).not.toContain('Descartada');
  });

  it('sin propuestas: texto de espera', () => {
    expect(html(<Marcador ronda={1} maxRondas={6} participantes={participantes} propuestas={[]} />)).toContain('Aún no hay propuestas');
  });

  it('ContadorRondas', () => {
    expect(html(<ContadorRondas ronda={3} maxRondas={6} />)).toContain('Ronda 3 de 6');
  });

  it('LineaRondas: una estación por ronda, la actual marcada por forma y texto, no solo por color', () => {
    const l = html(<LineaRondas ronda={2} maxRondas={6} />);
    expect(l).toMatch(/role="img"/);
    expect(l.match(/sf-estacion--hecha/g)).toHaveLength(1);
    expect(l.match(/sf-estacion--actual/g)).toHaveLength(1);
    expect(l.match(/sf-estacion--libre/g)).toHaveLength(4);
    expect(l).toContain('Ronda 2 de 6');
    expect(html(<LineaRondas ronda={4} maxRondas={6} final="acuerdo" />)).toContain('Ronda 4 de 6: acuerdo');
    expect(html(<LineaRondas ronda={0} maxRondas={6} />)).toContain('Preparando la mesa');
  });
});

describe('ficheros de web/src/ui nuevos', () => {
  const dir = join(process.cwd(), 'src/ui');
  const nuevos = readdirSync(dir).filter((f) => /^(Hilo|Marcador|Billete)\.tsx$/.test(f));

  it('existen Hilo.tsx y Marcador.tsx', () => {
    expect(nuevos).toEqual(expect.arrayContaining(['Hilo.tsx', 'Marcador.tsx']));
  });

  it.each(nuevos)('%s: sin style= ni colores hex, sin barrel de Astryx', (f) => {
    const src = readFileSync(join(dir, f), 'utf8');
    expect(src).not.toMatch(/style=/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(src).not.toMatch(/from\s+['"]@astryxdesign\/core['"]/);
  });

  it.each(nuevos)('%s: sin «IA», «LLM» ni «A2A» en textos visibles', (f) => {
    // Textos visibles: literales de cadena y texto JSX (sin comentarios).
    const src = readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    expect(src).not.toMatch(/\b(IA|LLM|A2A)\b/);
  });
});
