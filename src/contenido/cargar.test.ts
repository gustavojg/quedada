import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cargarPersonas } from './cargar.js';

const base = {
  id: 'ana',
  personalidad: {
    nombre: 'Ana',
    avatar: 'ana',
    color: '#6E4A9E',
    tono: 'ahorrador',
    terquedad: 3,
    muletillas: ['¿y eso cuánto cuesta?'],
  },
  preferencias: {
    presupuesto_max: 10,
    intereses: ['cultura'],
    energia: 2,
    franjas: { sabado: [{ desde: '10:00', hasta: '14:00' }], domingo: [] },
    ambiente: 'igual',
    lineas_rojas: [{ tipo: 'sin_coche' }],
  },
};

function dirCon(ficheros: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'personas-'));
  for (const [nombre, contenido] of Object.entries(ficheros)) fs.writeFileSync(path.join(dir, nombre), contenido);
  return dir;
}

function conCambio(f: (p: any) => void): string {
  const p = structuredClone(base) as any;
  f(p);
  return JSON.stringify(p);
}

describe('cargarPersonas', () => {
  it('carga las 4 personas de ejemplo con sus colores', () => {
    const personas = cargarPersonas();
    const colores = Object.fromEntries(personas.map((p) => [p.id, p.personalidad.color]));
    expect(colores).toEqual({ lucia: '#A86F00', marcos: '#3B4F8F', ana: '#6E4A9E', dani: '#13707A' });
    expect(personas.map((p) => p.id).sort()).toEqual(['ana', 'dani', 'lucia', 'marcos']);
    for (const p of personas) expect(p.preferencias.lineas_rojas.some((l) => l.tipo === 'sin_coche')).toBe(true);
  });

  it('acepta un fichero válido', () => {
    expect(cargarPersonas(dirCon({ 'ana.json': JSON.stringify(base) }))).toHaveLength(1);
  });

  it('terquedad fuera de rango falla con fichero y campo', () => {
    const dir = dirCon({ 'ana.json': conCambio((p) => (p.personalidad.terquedad = 9)) });
    expect(() => cargarPersonas(dir)).toThrow(/^ana\.json: personalidad\.terquedad: .+/);
  });

  it('línea roja con tipo desconocido falla con fichero y campo', () => {
    const dir = dirCon({ 'ana.json': conCambio((p) => (p.preferencias.lineas_rojas = [{ tipo: 'volar' }])) });
    expect(() => cargarPersonas(dir)).toThrow(/^ana\.json: preferencias\.lineas_rojas\.0\.tipo: .+/);
  });

  it('franja con desde >= hasta falla', () => {
    const dir = dirCon({
      'ana.json': conCambio((p) => (p.preferencias.franjas.sabado = [{ desde: '14:00', hasta: '14:00' }])),
    });
    expect(() => cargarPersonas(dir)).toThrow(/^ana\.json: preferencias\.franjas\.sabado\.0.*: .+/);
  });

  it('JSON mal formado lanza con el nombre del fichero', () => {
    const dir = dirCon({ 'ana.json': '{ no es json' });
    expect(() => cargarPersonas(dir)).toThrow(/^ana\.json: /);
  });

  it('id distinto del nombre de fichero falla', () => {
    const dir = dirCon({ 'otra.json': JSON.stringify(base) });
    expect(() => cargarPersonas(dir)).toThrow(/^otra\.json: id: /);
  });
});
