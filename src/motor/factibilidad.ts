import type { Preferencias, Temporal } from '../contenido/esquemas.js';
import { CATEGORIAS, cumple, textoCategoria, type Categoria } from './filtro.js';
import type { Opcion } from './opciones.js';

export type Participante = { nombre: string; prefs: Preferencias; temporales: Temporal[] };

export type Factibilidad =
  | { factible: true; validas: Opcion[] }
  | {
      factible: false;
      choques: { a: string; b: string }[];
      categorias: { categoria: Categoria; eliminadas: number }[];
      resumen: string;
    };

const SIN_OPCIONES = 'no hay opciones este fin de semana';

/** Cuenta por categoría y ordena por eliminadas descendente, desempate por nombre de categoría. */
function ranking(cuentas: Map<Categoria, number>): { categoria: Categoria; eliminadas: number }[] {
  return CATEGORIAS.filter((c) => (cuentas.get(c) ?? 0) > 0)
    .map((categoria) => ({ categoria, eliminadas: cuentas.get(categoria)! }))
    .sort((x, y) => y.eliminadas - x.eliminadas || (x.categoria < y.categoria ? -1 : x.categoria > y.categoria ? 1 : 0));
}

/**
 * ¿Queda alguna opción que cumpla `filtro.ts` para todos? Si no, explica el choque: pares sin opción común,
 * categorías que más eliminan y un resumen por persona con su restricción dominante.
 */
export function comprobarFactibilidad(participantes: Participante[], opciones: Opcion[]): Factibilidad {
  if (opciones.length === 0) return { factible: false, choques: [], categorias: [], resumen: SIN_OPCIONES };

  // resultados[i][k]: resultado de la opción k para el participante i.
  const resultados = participantes.map((p) => opciones.map((o) => cumple(o, p.prefs, p.temporales)));

  const validas = opciones.filter((_, k) => resultados.every((r) => r[k]!.ok));
  if (validas.length > 0) return { factible: true, validas };

  const choques: { a: string; b: string }[] = [];
  const pares: [number, number][] = [];
  for (let i = 0; i < participantes.length; i++)
    for (let j = i + 1; j < participantes.length; j++)
      if (!opciones.some((_, k) => resultados[i]![k]!.ok && resultados[j]![k]!.ok)) {
        choques.push({ a: participantes[i]!.nombre, b: participantes[j]!.nombre });
        pares.push([i, j]);
      }

  const global = new Map<Categoria, number>();
  for (let k = 0; k < opciones.length; k++) {
    const cats = new Set<Categoria>();
    for (const r of resultados) {
      const res = r[k]!;
      if (!res.ok) for (const v of res.violaciones) cats.add(v.categoria);
    }
    for (const c of cats) global.set(c, (global.get(c) ?? 0) + 1);
  }

  const implicados = pares.length > 0 ? pares[0]! : participantes.map((_, i) => i);
  const partes = implicados.flatMap((i) => {
    const propias = new Map<Categoria, number>();
    for (const res of resultados[i]!) {
      if (res.ok) continue;
      for (const c of new Set(res.violaciones.map((v) => v.categoria))) propias.set(c, (propias.get(c) ?? 0) + 1);
    }
    const top = ranking(propias)[0];
    const p = participantes[i]!;
    return top ? [`${p.nombre}: ${textoCategoria(top.categoria, p.prefs, p.temporales)}`] : [];
  });

  return {
    factible: false,
    choques,
    categorias: ranking(global),
    resumen: partes.length > 0 ? partes.join(' · ') : 'ninguna opción vale para todos',
  };
}
