import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cargarCatalogo } from './contenido/cargar.js';

const doc = fs.readFileSync(new URL('../docs/catalog-verification.md', import.meta.url), 'utf8');
const [antes, pendientes = ''] = doc.split('## Pendientes de verificar');
const planesTabla = antes!.split('## Planes del catálogo')[1] ?? '';

describe('docs/catalog-verification.md', () => {
  it('cada plan del catálogo aparece en la primera tabla con su revisado_el', () => {
    for (const p of cargarCatalogo()) {
      const fila = planesTabla.split('\n').find((l) => l.startsWith(`| ${p.id} |`));
      expect(fila, p.id).toBeDefined();
      expect(fila, p.id).toContain(p.revisado_el);
    }
  });

  it('c01–c38 están pendientes y no tienen fichero en el catálogo', () => {
    const ids = new Set(cargarCatalogo().map((p) => p.id));
    for (let i = 1; i <= 38; i++) {
      const c = `c${String(i).padStart(2, '0')}`;
      expect(pendientes, c).toContain(`| ${c} |`);
      expect(planesTabla, c).not.toContain(`| ${c} |`);
      expect(ids.has(c), c).toBe(false);
    }
  });
});
