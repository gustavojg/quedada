import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cargarCatalogo } from './contenido/cargar.js';

const doc = fs.readFileSync(new URL('../docs/catalog-verification.md', import.meta.url), 'utf8');

/** Filas de datos (`| ... |`, sin cabecera ni separador) de una sección `## <titulo>`, como celdas. */
function filas(titulo: string): string[][] {
  const trozo = doc.split(/^## /m).find((s) => s.startsWith(`${titulo}\n`)) ?? '';
  return trozo
    .split('\n')
    .filter((l) => l.startsWith('| '))
    .map((l) => l.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim()))
    .filter((c) => c[0] !== 'id' && c[0] !== 'candidato');
}

const cand = (n: number) => `c${String(n).padStart(2, '0')}`;
const ENTREGADOS = [1, 2, 3, 4, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 20, 21, 24, 25].map(cand);
const FUERA = [26, 27, 28, 29, 30, 31].map(cand);
const SIN_VERIFICAR = [5, 6, 7, 18, 19, 22, 23, 33].map(cand);
const PENDIENTES = [32, 34, 35, 36, 37, 38].map(cand);

const planes = filas('Planes del catálogo');
const fuera = filas('Fuera por trayecto');
const sinVerificar = filas('Sin verificar');
const pendientes = filas('Pendientes de verificar');

describe('docs/catalog-verification.md', () => {
  it('cada plan del catálogo aparece en «Planes del catálogo» con su revisado_el', () => {
    for (const p of cargarCatalogo()) {
      const fila = planes.find((c) => c[0] === p.id);
      expect(fila, p.id).toBeDefined();
      expect(fila![2], p.id).toBe(p.revisado_el);
    }
  });

  it('los 18 candidatos entregados están en «Planes del catálogo» con fuente y nota', () => {
    for (const c of ENTREGADOS) {
      const fila = planes.find((f) => f[1] === c);
      expect(fila, c).toBeDefined();
      expect(fila![3], `${c} fuente`).toBeTruthy();
      expect(fila![4], `${c} nota`).toBeTruthy();
    }
  });

  it('c26–c31 están en «Fuera por trayecto»', () => {
    expect(fuera.map((f) => f[0]).sort()).toEqual(FUERA);
  });

  it('c05, c06, c07, c18, c19, c22, c23 y c33 están en «Sin verificar» con motivo', () => {
    expect(sinVerificar.map((f) => f[0]).sort()).toEqual(SIN_VERIFICAR);
    for (const f of sinVerificar) expect(f[3], f[0]).toBeTruthy();
  });

  it('c32 y c34–c38 siguen en «Pendientes de verificar»', () => {
    expect(pendientes.map((f) => f[0]).sort()).toEqual(PENDIENTES);
  });

  it('ningún candidato de Fuera, Sin verificar o Pendientes tiene fichero en el catálogo', () => {
    const candidatos = new Set(planes.map((f) => f[1]));
    const ids = new Set(cargarCatalogo().map((p) => p.id));
    for (const f of [...fuera, ...sinVerificar, ...pendientes]) {
      expect(candidatos.has(f[0]!), f[0]).toBe(false);
      expect(ids.has(f[0]!), f[0]).toBe(false);
    }
  });

  it('ningún candidato sale en más de una sección', () => {
    const todos = [
      ...planes.map((f) => f[1]!),
      ...fuera.map((f) => f[0]!),
      ...sinVerificar.map((f) => f[0]!),
      ...pendientes.map((f) => f[0]!),
    ].filter((c) => /^c\d\d$/.test(c));
    expect(new Set(todos).size).toBe(todos.length);
  });
});
